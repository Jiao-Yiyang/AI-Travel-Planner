import type { MapConfig } from '../types'

const MAP_CFG_KEY = 'ai_travel_map_config_v1'

export function loadMapConfig(): MapConfig | null {
  try {
    const raw = localStorage.getItem(MAP_CFG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MapConfig> & { amapKey?: string }

    const provider = parsed?.provider ?? 'amap'
    const legacyKey = typeof parsed?.amapKey === 'string' ? parsed.amapKey.trim() : ''
    const jsKey = typeof parsed?.amapJsKey === 'string' ? parsed.amapJsKey.trim() : legacyKey
    const serviceKey = typeof parsed?.amapServiceKey === 'string' ? parsed.amapServiceKey.trim() : legacyKey

    if (!jsKey && !serviceKey) {
      return null
    }

    return {
      provider,
      amapJsKey: jsKey,
      amapServiceKey: serviceKey,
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
      amapJsKey: config.amapJsKey,
      amapServiceKey: config.amapServiceKey,
    })
  )
}
