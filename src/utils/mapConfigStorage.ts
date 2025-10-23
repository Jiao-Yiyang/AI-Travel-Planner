import type { MapConfig } from '../types'

const MAP_CFG_KEY = 'ai_travel_map_config_v1'

export function loadMapConfig(): MapConfig | null {
  try {
    const raw = localStorage.getItem(MAP_CFG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MapConfig>
    if (!parsed || typeof parsed.amapKey !== 'string' || !parsed.amapKey.trim()) {
      return null
    }
    return {
      provider: parsed.provider ?? 'amap',
      amapKey: parsed.amapKey.trim(),
    }
  } catch (error) {
    console.warn('[map-config] load failed', error)
    return null
  }
}

export function saveMapConfig(config: MapConfig | null) {
  if (!config) {
    localStorage.removeItem(MAP_CFG_KEY)
    return
  }
  localStorage.setItem(
    MAP_CFG_KEY,
    JSON.stringify({
      provider: config.provider,
      amapKey: config.amapKey,
    })
  )
}
