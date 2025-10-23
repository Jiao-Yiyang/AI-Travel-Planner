import type { ModelConfig } from '../types'

const CFG_KEY = 'ai_travel_deepseek_config_v1'

const defaultConfig: ModelConfig = {
  apiKey: ''
}

export function loadConfig(): ModelConfig {
  try {
    const raw = localStorage.getItem(CFG_KEY)
    if (!raw) {
      return defaultConfig
    }
    const parsed = JSON.parse(raw) as Partial<ModelConfig>
    return {
      ...defaultConfig,
      ...parsed,
    }
  } catch (error) {
    console.warn('[config] load failed', error)
    return defaultConfig
  }
}

export function saveConfig(config: ModelConfig) {
  localStorage.setItem(CFG_KEY, JSON.stringify(config))
}

export function clearConfig() {
  localStorage.removeItem(CFG_KEY)
}
