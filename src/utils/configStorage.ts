const CFG_KEY = 'ai_travel_config_v1'

export type ModelConfig = {
  provider: 'openai' | 'custom'
  apiKey?: string
  model?: string
  endpoint?: string // custom endpoint that accepts POST with { prompt }
}

export function loadConfig(): ModelConfig | null {
  try {
    const raw = localStorage.getItem(CFG_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch (e) {
    console.warn('loadConfig error', e)
    return null
  }
}

export function saveConfig(cfg: ModelConfig) {
  localStorage.setItem(CFG_KEY, JSON.stringify(cfg))
}

export function clearConfig() {
  localStorage.removeItem(CFG_KEY)
}
