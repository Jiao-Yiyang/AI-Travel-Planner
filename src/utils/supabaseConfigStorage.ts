import type { SupabaseConfig } from '../types'

const STORAGE_KEY = 'ai_travel_supabase_config_v1'

export const loadSupabaseConfig = (): SupabaseConfig | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SupabaseConfig>
    if (!parsed.url || !parsed.anonKey) return null
    return {
      url: parsed.url,
      anonKey: parsed.anonKey,
    }
  } catch (error) {
    console.warn('[supabase-config] load failed', error)
    return null
  }
}

export const saveSupabaseConfig = (config: SupabaseConfig | null) => {
  if (!config) {
    localStorage.removeItem(STORAGE_KEY)
    return
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
}
