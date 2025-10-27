import CryptoJS from 'crypto-js'
import { Base64 } from 'js-base64'
import type { SpeechConfig } from '../types'

const HOST = 'iat-api.xfyun.cn'
const PATH = '/v2/iat'
const REQUEST_LINE = 'GET /v2/iat HTTP/1.1'
export const TARGET_SAMPLE_RATE = 16000

export function createIatUrl(config: SpeechConfig) {
  const date = new Date().toUTCString()
  const signatureOrigin = `host: ${HOST}\ndate: ${date}\n${REQUEST_LINE}`
  const signatureSha = CryptoJS.HmacSHA256(signatureOrigin, config.apiSecret)
  const signature = CryptoJS.enc.Base64.stringify(signatureSha)
  const authorizationOrigin = `api_key="${config.apiKey}", algorithm="hmac-sha256", headers="host date request-line", signature="${signature}"`
  const authorization = Base64.encode(authorizationOrigin)
  const query = new URLSearchParams({
    authorization,
    date,
    host: HOST,
  })
  return `wss://${HOST}${PATH}?${query.toString()}`
}

export function downsampleToInt16(buffer: Float32Array, inputSampleRate: number, targetSampleRate = TARGET_SAMPLE_RATE) {
  if (targetSampleRate <= 0) {
    throw new Error('invalid target sample rate')
  }

  if (inputSampleRate <= targetSampleRate) {
    const result = new Int16Array(buffer.length)
    for (let i = 0; i < buffer.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, buffer[i]))
      result[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
    }
    return result
  }

  const ratio = inputSampleRate / targetSampleRate
  const newLength = Math.round(buffer.length / ratio)
  const result = new Int16Array(newLength)

  for (let i = 0; i < newLength; i += 1) {
    const start = Math.round(i * ratio)
    const end = Math.round((i + 1) * ratio)
    let sum = 0
    let count = 0
    for (let j = start; j < end && j < buffer.length; j += 1) {
      sum += buffer[j]
      count += 1
    }
    const sample = count > 0 ? sum / count : 0
    const clamped = Math.max(-1, Math.min(1, sample))
    result[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff
  }

  return result
}

export function encodePcmFrame(frame: Float32Array, inputSampleRate: number, targetSampleRate = TARGET_SAMPLE_RATE) {
  const pcm = downsampleToInt16(frame, inputSampleRate, targetSampleRate)
  const uint8 = new Uint8Array(pcm.buffer)
  return Base64.fromUint8Array(uint8)
}

export interface IatResultPayload {
  code: number
  message?: string
  sid?: string
  data?: {
    status?: number
    result?: {
      ws?: Array<{
        cw?: Array<{ w?: string }>
      }>
    }
  }
}

export function parseIatResult(payload: IatResultPayload | null | undefined) {
  if (!payload) return { text: '', isFinal: false }
  const status = payload.data?.status ?? 0
  const words = payload.data?.result?.ws
  if (!Array.isArray(words)) {
    return {
      text: '',
      isFinal: status === 2,
    }
  }

  const text = words
    .map((item) => item.cw?.map((candidate) => candidate.w ?? '').join('') ?? '')
    .join('')

  return {
    text,
    isFinal: status === 2,
  }
}

export interface SpeechTestResult {
  ok: boolean
  message: string
}

export function testIatCredentials(config: SpeechConfig, timeoutMs = 5000): Promise<SpeechTestResult> {
  return new Promise((resolve) => {
    let settled = false
    let timer: number | null = null
    let socket: WebSocket | null = null

    const finish = (result: SpeechTestResult) => {
      if (settled) return
      settled = true
      if (timer !== null) {
        window.clearTimeout(timer)
        timer = null
      }
      if (socket && socket.readyState === WebSocket.OPEN) {
        try {
          socket.close()
        } catch (error) {
          console.warn('[speech-test] close websocket failed', error)
        }
      }
      resolve(result)
    }

    try {
      const url = createIatUrl(config)
      socket = new WebSocket(url)
    } catch (error) {
      const message = error instanceof Error ? error.message : '无法创建测试连接。'
      finish({ ok: false, message: `无法创建科大讯飞测试连接：${message}` })
      return
    }

    const accent = config.accent && config.accent.trim() ? config.accent.trim() : 'mandarin'

    timer = window.setTimeout(() => {
      finish({ ok: false, message: '测试超时，请检查网络或凭据是否正确。' })
    }, timeoutMs)

    socket.onopen = () => {
      if (!socket) return
      try {
        socket.send(
          JSON.stringify({
            common: { app_id: config.appId },
            business: {
              language: 'zh_cn',
              domain: 'iat',
              accent,
              vad_eos: 1000,
            },
            data: {
              status: 2,
              format: 'audio/L16;rate=16000',
              encoding: 'raw',
              audio: '',
            },
          })
        )
      } catch (error) {
        const message = error instanceof Error ? error.message : '发送测试数据失败。'
        finish({ ok: false, message: `发送测试数据失败：${message}` })
      }
    }

    socket.onmessage = (event) => {
      try {
        const payload: IatResultPayload = JSON.parse(event.data)
        if (payload.code === 0) {
          finish({ ok: true, message: '凭据有效，成功建立讯飞语音识别连接。' })
        } else {
          const detail = payload.message ? `${payload.message}（错误码 ${payload.code}）` : `错误码 ${payload.code}`
          finish({ ok: false, message: `科大讯飞返回错误：${detail}` })
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : '解析响应失败。'
        finish({ ok: false, message: `解析测试响应失败：${message}` })
      }
    }

    socket.onerror = (event) => {
      console.warn('[speech-test] websocket error event', event)
      finish({ ok: false, message: '测试连接出现错误，请检查凭据与网络。' })
    }

    socket.onclose = (event) => {
      if (settled) return
      if (event.code === 1000) {
        finish({ ok: false, message: '连接在收到响应前关闭，请重试。' })
      } else {
        const reason = event.reason ? `：${event.reason}` : ''
        finish({ ok: false, message: `测试连接被关闭${reason}（code ${event.code}）。` })
      }
    }
  })
}
