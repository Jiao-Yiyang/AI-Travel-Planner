import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { SupabaseConfig } from '../types'

let client: SupabaseClient | null = null
let activeConfig: SupabaseConfig | null = null

const createSupabaseClient = (config: SupabaseConfig) =>
  createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  })

export const configureSupabase = (config: SupabaseConfig | null) => {
  activeConfig = config
  client = config ? createSupabaseClient(config) : null
}

export const getSupabaseClient = () => client

export const getSupabaseConfig = () => activeConfig

export const isSupabaseConfigured = () => Boolean(client)

export const getEnvSupabaseConfig = (): SupabaseConfig | null => {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !anonKey) return null
  return { url, anonKey }
}

export const testSupabaseConnection = async (config: SupabaseConfig): Promise<{ ok: boolean; message: string }> => {
  try {
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
      },
    })

    if (!response.ok) {
      const text = await response.text()
      return {
        ok: false,
        message: text || `连接失败：${response.status}`,
      }
    }

    return { ok: true, message: '连接成功，Supabase 配置可用。' }
  } catch (error) {
    const message = error instanceof Error ? error.message : '连接失败，出现未知错误。'
    return { ok: false, message }
  }
}
