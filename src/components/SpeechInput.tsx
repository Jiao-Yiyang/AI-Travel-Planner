import React, { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import type { SpeechConfig } from '../types'
import { createIatUrl, encodePcmFrame, parseIatResult } from '../utils/xfyun'
import type { IatResultPayload } from '../utils/xfyun'

type Props = {
  onSubmit: (text: string) => void
  onSpeechChange?: (text: string) => void
}

type Engine = 'idle' | 'xfyun'

export default function SpeechInput({ onSubmit, onSpeechChange }: Props) {
  const { speechConfig } = useApp()

  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [engine, setEngine] = useState<Engine>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const committedTextRef = useRef('')
  const isMountedRef = useRef(true)

  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const sampleRateRef = useRef<number>(16000)
  const queueRef = useRef<string[]>([])
  const firstFrameSentRef = useRef(false)
  const activeSpeechConfigRef = useRef<SpeechConfig | null>(null)
  const closeTimeoutRef = useRef<number | null>(null)

  const manualStopRef = useRef(false)
  const xfyunCommittedRef = useRef('')
  const livePreviewRef = useRef('')
  const textSnapshotRef = useRef('')
  const speechConfigRef = useRef<SpeechConfig | null>(speechConfig ?? null)

  useEffect(() => {
    speechConfigRef.current = speechConfig ?? null
  }, [speechConfig])

  useEffect(() => {
    return () => {
      isMountedRef.current = false
      stopAudioCapture()
      const ws = wsRef.current
      if (ws) {
        try {
          ws.close()
        } catch (error) {
          console.warn('[speech] close websocket failed', error)
        }
      }
      wsRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!onSpeechChange) return
    onSpeechChange(text)
  }, [text, onSpeechChange])

  useEffect(() => {
    textSnapshotRef.current = text
  }, [text])

  const clearClosingTimer = () => {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current)
      closeTimeoutRef.current = null
    }
  }

  const stopAudioCapture = () => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect()
      } catch (err) {
        // ignore
      }
      processorRef.current.onaudioprocess = null
      processorRef.current = null
    }

    if (audioContextRef.current) {
      const ctx = audioContextRef.current
      audioContextRef.current = null
      ctx.close().catch(() => null)
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }
  }

  const resetXfyunState = () => {
    clearClosingTimer()
    stopAudioCapture()
    queueRef.current = []
    firstFrameSentRef.current = false
    activeSpeechConfigRef.current = null
    if (isMountedRef.current) {
      setListening(false)
      setEngine('idle')
    }
  }

  const flushFrames = () => {
    const ws = wsRef.current
    const config = activeSpeechConfigRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN || !config) return

    while (queueRef.current.length > 0) {
      const audio = queueRef.current.shift()
      if (!audio) break

      if (!firstFrameSentRef.current) {
        const payload = {
          common: { app_id: config.appId },
          business: {
            language: 'zh_cn',
            domain: 'iat',
            accent: config.accent && config.accent.trim() ? config.accent.trim() : 'mandarin',
          },
          data: {
            status: 0,
            format: 'audio/L16;rate=16000',
            encoding: 'raw',
            audio,
          },
        }
        ws.send(JSON.stringify(payload))
        firstFrameSentRef.current = true
      } else {
        ws.send(
          JSON.stringify({
            data: {
              status: 1,
              format: 'audio/L16;rate=16000',
              encoding: 'raw',
              audio,
            },
          })
        )
      }
    }
  }

  const forceCloseSocket = () => {
    const ws = wsRef.current
    if (!ws) return
    wsRef.current = null
    try {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close()
      }
    } catch (error) {
      console.warn('[speech] force close websocket failed', error)
    }
    resetXfyunState()
  }

  const handleIatMessage = (payload: IatResultPayload) => {
    if (payload.code !== 0) {
      const detail = payload.message
        ? `讯飞识别出错（${payload.code}）：${payload.message}`
        : `讯飞语音识别失败（错误码 ${payload.code}）`
      setErrorMessage(detail)
      forceCloseSocket()
      return
    }

    const { text: rawChunk = '', isFinal } = parseIatResult(payload)
    const trimmedChunk = rawChunk.trim()

    if (trimmedChunk) {
      if (isFinal) {
        xfyunCommittedRef.current = `${xfyunCommittedRef.current}${trimmedChunk}`
        const finalText = xfyunCommittedRef.current.trim()
        livePreviewRef.current = finalText
        committedTextRef.current = finalText
        setText(finalText)
      } else {
        const preview = `${xfyunCommittedRef.current}${trimmedChunk}`.trim()
        const nextText = preview || trimmedChunk
        livePreviewRef.current = nextText
        setText(nextText)
      }
    } else if (isFinal) {
      const fallback = livePreviewRef.current || xfyunCommittedRef.current || textSnapshotRef.current
      const finalText = fallback.trim()
      if (finalText) {
        xfyunCommittedRef.current = finalText
        committedTextRef.current = finalText
        setText(finalText)
      }
    }

    if (payload.data?.status === 2) {
      const ws = wsRef.current
      if (ws && ws.readyState === WebSocket.OPEN) {
        clearClosingTimer()
        closeTimeoutRef.current = window.setTimeout(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.close()
            } catch (err) {
              console.warn('[speech] close websocket after final failed', err)
            }
          }
        }, 120)
      }
    }
  }

  const startXfyun = async (config: SpeechConfig) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('当前浏览器不支持麦克风访问，无法启用语音输入。')
      return false
    }

    const AudioContextCtor = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext | undefined
    if (!AudioContextCtor) {
      setErrorMessage('当前浏览器不支持 Web Audio API，无法使用讯飞语音识别。')
      return false
    }

    let stream: MediaStream

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      setErrorMessage('无法访问麦克风，请在浏览器中授予录音权限。')
      return false
    }

    const audioContext = new AudioContextCtor()
    sampleRateRef.current = audioContext.sampleRate

    const source = audioContext.createMediaStreamSource(stream)
    const processor = audioContext.createScriptProcessor(4096, 1, 1)
    const silenceGain = audioContext.createGain()
    silenceGain.gain.value = 0
    processor.connect(silenceGain)
    silenceGain.connect(audioContext.destination)
    source.connect(processor)

    mediaStreamRef.current = stream
    audioContextRef.current = audioContext
    processorRef.current = processor

    processor.onaudioprocess = (event) => {
      const channelData = event.inputBuffer.getChannelData(0)
      const audio = encodePcmFrame(channelData, sampleRateRef.current)
      queueRef.current.push(audio)
      flushFrames()
    }

    try {
      await audioContext.resume()
    } catch (error) {
      console.warn('[speech] resume audio context failed', error)
    }

    let ws: WebSocket
    try {
      ws = new WebSocket(createIatUrl(config))
    } catch (error) {
      setErrorMessage('无法连接科大讯飞语音识别，请检查配置是否正确。')
      stopAudioCapture()
      return false
    }

    queueRef.current = []
    firstFrameSentRef.current = false
    activeSpeechConfigRef.current = config
    xfyunCommittedRef.current = ''
    wsRef.current = ws
    setEngine('xfyun')
    setListening(true)
    setErrorMessage(null)

    ws.onopen = () => {
      flushFrames()
    }

    ws.onmessage = (event) => {
      try {
        const payload: IatResultPayload = JSON.parse(event.data)
        handleIatMessage(payload)
      } catch (error) {
        console.warn('[speech] parse websocket message failed', error)
      }
    }

    ws.onerror = () => {
      setErrorMessage('科大讯飞语音识别连接异常，请检查网络或配置。')
      forceCloseSocket()
    }

    ws.onclose = (event) => {
      wsRef.current = null
      const closedEarly = !firstFrameSentRef.current
      resetXfyunState()

      if (manualStopRef.current) {
        return
      }

      if (closedEarly) {
        setErrorMessage('科大讯飞鉴权失败或凭据无效，请在配置页检查 AppID、API Key、API Secret。')
        return
      }

      if (event.code !== 1000) {
        const reason = event.reason ? `（${event.reason}）` : ''
        setErrorMessage(`科大讯飞语音识别连接已关闭${reason}，请稍后重试。`)
      }
    }

    return true
  }

  const stopXfyun = () => {
    flushFrames()
    const ws = wsRef.current
    if (ws) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(
            JSON.stringify({
              data: {
                status: 2,
                format: 'audio/L16;rate=16000',
                encoding: 'raw',
                audio: '',
              },
            })
          )
        } catch (error) {
          console.warn('[speech] send final frame failed', error)
        }
        clearClosingTimer()
        closeTimeoutRef.current = window.setTimeout(() => {
          if (ws.readyState !== WebSocket.CLOSED && ws.readyState !== WebSocket.CLOSING) {
            try {
              ws.close()
            } catch (err) {
              console.warn('[speech] close websocket timeout', err)
            }
          }
        }, 500)
      } else if (ws.readyState === WebSocket.CONNECTING) {
        try {
          ws.close()
        } catch (error) {
          console.warn('[speech] close websocket while connecting failed', error)
        }
      }
    }
    resetXfyunState()
  }

  const start = async () => {
    if (text.trim()) {
      const confirmed = typeof window === 'undefined' ? true : window.confirm('开始新的语音录入会清空当前文本，是否继续？')
      if (!confirmed) {
        return
      }
    }

    setErrorMessage(null)
    setText('')
    committedTextRef.current = ''
    xfyunCommittedRef.current = ''
  livePreviewRef.current = ''
    manualStopRef.current = false
    setEngine('idle')

    const config = speechConfigRef.current
    if (config) {
      const started = await startXfyun(config)
      if (started) {
        return
      }
    }

    setErrorMessage('科大讯飞语音识别未配置或连接失败，请检查配置。')
  }

  const stop = () => {
    manualStopRef.current = true
    if (engine === 'xfyun') {
      stopXfyun()
    }

    setListening(false)
    setEngine('idle')
  }

  return (
    <div className="speech-input">
      <label>语音或文字描述旅行需求</label>
      <textarea
        value={text}
        onChange={(event) => {
          const value = event.target.value
          setText(value)
          committedTextRef.current = value
          xfyunCommittedRef.current = value
        }}
        rows={4}
        placeholder="请用自然语言描述目的地、天数、预算、偏好等信息"
      />
      <div className="controls">
        <button className="btn" type="button" onClick={() => (listening ? stop() : start())}>
          {listening ? '停止录音' : '开始语音'}
          {engine === 'xfyun' && listening ? '（讯飞）' : ''}
        </button>
        <button
          className="btn ghost"
          type="button"
          onClick={() => {
            setText('')
            committedTextRef.current = ''
            xfyunCommittedRef.current = ''
            livePreviewRef.current = ''
          }}
        >
          清空内容
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => {
            const trimmed = text.trim()
            if (!trimmed) return
            committedTextRef.current = trimmed
            xfyunCommittedRef.current = trimmed
            onSubmit(trimmed)
          }}
          disabled={!text.trim()}
        >
          应用语音描述
        </button>
      </div>
      {errorMessage && (
        <div className="toast toast--error" role="status" aria-live="polite">
          {errorMessage}
        </div>
      )}
      <div className="hint">
        语音内容会在提交表单时与下方选项合并成同一提示词；如有冲突，以语音描述为准。示例：”想去日本东京 5 天，预算 1 万元，偏好美食和动漫“。
      </div>
    </div>
  )
}
