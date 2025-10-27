import type { SpeechConfig } from '../types'

const SPEECH_CFG_KEY = 'ai_travel_speech_config_v1'

const normalize = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export function loadSpeechConfig(): SpeechConfig | null {
  try {
    const raw = localStorage.getItem(SPEECH_CFG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SpeechConfig> & Record<string, unknown>

    const provider = (parsed?.provider as SpeechConfig['provider']) ?? 'xfyun'
    const appId = normalize(parsed?.appId)
    const apiKey = normalize(parsed?.apiKey)
    const apiSecret = normalize(parsed?.apiSecret)
    const accent = normalize(parsed?.accent)

    if (!appId || !apiKey || !apiSecret) {
      return null
    }

    return {
      provider,
      appId,
      apiKey,
      apiSecret,
      accent: accent || undefined,
    }
  } catch (error) {
    console.warn('[speech-config] load failed', error)
    return null
  }
}

export function saveSpeechConfig(config: SpeechConfig | null) {
  if (!config) {
    localStorage.removeItem(SPEECH_CFG_KEY)
    return
  }

  localStorage.setItem(
    SPEECH_CFG_KEY,
    JSON.stringify({
      provider: config.provider,
      appId: config.appId,
      apiKey: config.apiKey,
      apiSecret: config.apiSecret,
      accent: config.accent ?? '',
    })
  )
}
