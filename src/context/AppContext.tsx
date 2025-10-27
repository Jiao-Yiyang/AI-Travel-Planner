import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { v4 as uuid } from 'uuid'
import type { PlannerRequest, PlannerResponse, TripPlan, ModelConfig, SupabaseConfig, MapConfig, SpeechConfig } from '../types'
import { loadTrips, upsertTrip, deleteTrip as removeTrip, clearTrips, updateTrip } from '../utils/storage'
import { loadConfig, saveConfig } from '../utils/configStorage'
import { generatePlan } from '../utils/ai'
import {
  configureSupabase,
  getEnvSupabaseConfig,
  getSupabaseClient,
  isSupabaseConfigured,
  testSupabaseConnection,
} from '../utils/supabaseClient'
import { loadSupabaseConfig, saveSupabaseConfig } from '../utils/supabaseConfigStorage'
import { listRemoteTrips, upsertRemoteTrip, deleteRemoteTrip, replaceRemoteTrip, clearRemoteTrips } from '../utils/tripService'
import { loadMapConfig, saveMapConfig } from '../utils/mapConfigStorage'
import { loadSpeechConfig, saveSpeechConfig } from '../utils/speechConfigStorage'
import { testIatCredentials } from '../utils/xfyun'

const DEEPSEEK_MODEL = 'deepseek-chat'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const ensureUuid = (value?: string | null) => (value && UUID_PATTERN.test(value) ? value : uuid())

interface AppContextValue {
  request: PlannerRequest | null
  plan: TripPlan | null
  rawResponse?: string
  isLoading: boolean
  error: string | null
  savedPlans: TripPlan[]
  modelConfig: ModelConfig | null
  mapConfig: MapConfig | null
  speechConfig: SpeechConfig | null
  supabaseConfig: SupabaseConfig | null
  storageMode: 'guest' | 'supabase'
  currentUser: User | null
  authLoading: boolean
  setRequest: (request: PlannerRequest) => void
  generate: (request: PlannerRequest) => Promise<void>
  overwritePlan: (plan: TripPlan) => void
  saveCurrentPlan: () => Promise<{ ok: boolean; message: string; mode: 'local' | 'supabase' }>
  loadPlan: (id: string) => Promise<TripPlan | null>
  deletePlan: (id: string) => Promise<void>
  updatePlan: (id: string, updates: Partial<TripPlan>) => Promise<void>
  toggleFavorite: (id: string) => Promise<void>
  clearSavedPlans: () => Promise<void>
  updateModelConfig: (cfg: ModelConfig) => void
  updateMapConfig: (cfg: MapConfig | null) => void
  updateSpeechConfig: (cfg: SpeechConfig | null) => void
  testSpeechConfig: (cfg: SpeechConfig) => Promise<{ ok: boolean; message: string }>
  testModelConnection: () => Promise<{ ok: boolean; message: string }>
  updateSupabaseConfig: (cfg: SupabaseConfig | null) => Promise<void>
  testSupabase: (cfg: SupabaseConfig) => Promise<{ ok: boolean; message: string }>
  clearError: () => void
  signInAsGuest: () => void
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<{ needsVerification: boolean }>
  signOut: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export const useApp = () => {
  const ctx = useContext(AppContext)
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider')
  }
  return ctx
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [request, setRequest] = useState<PlannerRequest | null>(null)
  const [plan, setPlan] = useState<TripPlan | null>(null)
  const [rawResponse, setRawResponse] = useState<string>('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedPlans, setSavedPlans] = useState<TripPlan[]>([])
  const [modelConfig, setModelConfig] = useState<ModelConfig | null>(null)
  const [mapConfig, setMapConfig] = useState<MapConfig | null>(null)
  const [speechConfig, setSpeechConfig] = useState<SpeechConfig | null>(null)
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig | null>(null)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [storageMode, setStorageMode] = useState<'guest' | 'supabase'>('guest')

  useEffect(() => {
    setModelConfig(loadConfig())
    setMapConfig(loadMapConfig())
    setSpeechConfig(loadSpeechConfig())
  }, [])

  useEffect(() => {
    const stored = loadSupabaseConfig()
    const envConfig = getEnvSupabaseConfig()
    setSupabaseConfig(stored ?? envConfig ?? null)
  }, [])

  useEffect(() => {
    configureSupabase(supabaseConfig)

    if (!supabaseConfig) {
      setAuthLoading(false)
      setCurrentUser(null)
      setStorageMode('guest')
      return
    }

    const client = getSupabaseClient()
    if (!client) {
      setAuthLoading(false)
      setCurrentUser(null)
      setStorageMode('guest')
      return
    }

    let unsubscribed = false
    setAuthLoading(true)

    const syncSession = async () => {
      const { data, error } = await client.auth.getSession()
      if (unsubscribed) return
      if (error) {
        console.warn('[auth] failed to get session', error.message)
        setCurrentUser(null)
        setStorageMode('guest')
      } else if (data.session?.user) {
        setCurrentUser(data.session.user)
        setStorageMode('supabase')
      } else {
        setCurrentUser(null)
        setStorageMode('guest')
      }
      setAuthLoading(false)
    }

    syncSession()

    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setCurrentUser(session.user)
        setStorageMode('supabase')
      } else {
        setCurrentUser(null)
        setStorageMode('guest')
      }
    })

    return () => {
      unsubscribed = true
      subscription.subscription.unsubscribe()
    }
  }, [supabaseConfig])

  useEffect(() => {
    if (authLoading) return

    let active = true

    const hydrateTrips = async () => {
      if (storageMode !== 'supabase') {
        const localTrips = typeof window !== 'undefined' ? loadTrips() : []
        setSavedPlans(localTrips)
        return
      }

      const client = getSupabaseClient()
      if (currentUser && client) {
        try {
          const remoteTrips = await listRemoteTrips(currentUser.id)
          if (active) {
            setSavedPlans(remoteTrips)
          }
        } catch (err) {
          console.error(err)
          if (active) {
            const message = err instanceof Error ? err.message : '加载云端行程失败'
            setError(`加载云端行程失败：${message}`)
            setSavedPlans([])
          }
        }
        return
      }

      setSavedPlans([])
    }

    hydrateTrips()

    return () => {
      active = false
    }
  }, [currentUser, authLoading])

  const generate = async (nextRequest: PlannerRequest) => {
    if (!modelConfig?.apiKey) {
      setError('请先在“配置”页填写有效的 DeepSeek API Key。')
      return
    }

    setIsLoading(true)
    setError(null)
    setRequest(nextRequest)

    try {
      const response: PlannerResponse = await generatePlan(nextRequest, modelConfig)
      const normalizedId = ensureUuid(response.plan.id)
      const newPlan: TripPlan = {
        ...response.plan,
        id: normalizedId,
        createdAt: response.plan.createdAt || new Date().toISOString(),
        model: DEEPSEEK_MODEL,
        prompt: response.plan.prompt || undefined,
        label: response.plan.label || response.plan.destination,
        mapCenter: response.plan.mapCenter ?? nextRequest.selectedLocation?.coordinates ?? response.plan.mapCenter,
      }
      setPlan(newPlan)
      setRawResponse(response.rawText)
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : '生成行程时出现未知错误')
    } finally {
      setIsLoading(false)
    }
  }

  const overwritePlan = (nextPlan: TripPlan) => {
    setPlan(nextPlan)
  }

  const saveCurrentPlan = useCallback(async (): Promise<{ ok: boolean; message: string; mode: 'local' | 'supabase' }> => {
    if (!plan) {
      const mode = storageMode === 'supabase' ? 'supabase' : 'local'
      return { ok: false, message: '暂无生成的行程可保存，请先生成旅行计划。', mode }
    }

    const basePlan: TripPlan = {
      ...plan,
      id: ensureUuid(plan.id),
      label: plan.label || plan.destination,
    }

    if (storageMode !== 'supabase') {
      const updated = upsertTrip(basePlan)
      setSavedPlans(updated)
      setPlan(basePlan)
      setError(null)
      return {
        ok: true,
        message: '行程已保存到本地收藏。',
        mode: 'local',
      }
    }

    const client = getSupabaseClient()
    if (!client || !currentUser) {
      const message = '当前未登录 Supabase，无法保存云端行程。'
      setError(message)
      return { ok: false, message, mode: 'supabase' }
    }

    try {
      const saved = await upsertRemoteTrip(basePlan, currentUser.id)
      setSavedPlans((prev) => {
        const index = prev.findIndex((item) => item.id === saved.id)
        if (index >= 0) {
          const clone = [...prev]
          clone.splice(index, 1, saved)
          return clone
        }
        return [saved, ...prev]
      })
      setPlan(saved)
      setError(null)
      return {
        ok: true,
        message: '行程已成功同步到云端收藏。',
        mode: 'supabase',
      }
    } catch (err) {
      console.error(err)
      const errorMessage = err instanceof Error ? err.message : '未知错误'
      const message = `云端保存失败：${errorMessage}`
      setError(message)
      return {
        ok: false,
        message,
        mode: 'supabase',
      }
    }
  }, [plan, storageMode, currentUser])

  const loadPlan = useCallback(async (id: string): Promise<TripPlan | null> => {
    if (storageMode === 'supabase') {
      const client = getSupabaseClient()
      if (!client || !currentUser) {
        setError('当前未登录 Supabase，无法读取云端行程。')
        return null
      }

      const existing = savedPlans.find((p) => p.id === id)
      if (existing) {
        setPlan(existing)
        return existing
      }

      try {
        const remoteTrips = await listRemoteTrips(currentUser.id)
        setSavedPlans(remoteTrips)
        const target = remoteTrips.find((trip) => trip.id === id)
        if (target) {
          setPlan(target)
          return target
        }
      } catch (err) {
        console.error(err)
        const message = err instanceof Error ? err.message : '加载行程失败'
        setError(`云端行程加载失败：${message}`)
      }
      return null
    }

    const refreshed = loadTrips()
    setSavedPlans(refreshed)
    const match = refreshed.find((p) => p.id === id)
    if (match) {
      setPlan(match)
      return match
    }
    return null
  }, [currentUser, savedPlans, storageMode])

  const deletePlan = useCallback(async (id: string) => {
    try {
      if (storageMode === 'supabase') {
        const client = getSupabaseClient()
        if (!client || !currentUser) {
          setError('当前未登录 Supabase，无法删除云端行程。')
          return
        }
        try {
          await deleteRemoteTrip(id, currentUser.id)
          setSavedPlans((prev) => prev.filter((trip) => trip.id !== id))
          if (plan?.id === id) {
            setPlan(null)
          }
          setError(null)
          return
        } catch (err) {
          const message = err instanceof Error ? err.message : '删除行程失败'
          setError(`云端删除失败：${message}`)
          return
        }
      } else {
        const updated = removeTrip(id)
        setSavedPlans(updated)
      }

      if (plan?.id === id) {
        setPlan(null)
      }
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : '删除行程失败')
    }
  }, [currentUser, plan, storageMode])

  const updatePlan = useCallback(async (id: string, updates: Partial<TripPlan>) => {
    if (storageMode === 'supabase') {
      const client = getSupabaseClient()
      if (!client || !currentUser) {
        setError('当前未登录 Supabase，无法更新云端行程。')
        return
      }
      const existing = savedPlans.find((trip) => trip.id === id)
      if (!existing) {
        setError('未找到需要更新的云端行程。')
        return
      }

      const nextPlan = { ...existing, ...updates }

      try {
        const saved = await replaceRemoteTrip(id, nextPlan, currentUser.id)
        setSavedPlans((prev) => prev.map((trip) => (trip.id === id ? saved : trip)))
        if (plan?.id === id) {
          setPlan(saved)
        }
        setError(null)
      } catch (err) {
        console.error(err)
        const message = err instanceof Error ? err.message : '更新行程失败'
        setError(`云端更新失败：${message}`)
      }
      return
    }

    const updatedList = updateTrip(id, updates)
    setSavedPlans(updatedList)
    if (plan?.id === id) {
      setPlan((prev) => (prev ? { ...prev, ...updates } : prev))
    }
  }, [currentUser, savedPlans, plan, storageMode])

  const toggleFavorite = useCallback(async (id: string) => {
    const target = savedPlans.find((p) => p.id === id)
    const nextValue = !target?.favorite
    await updatePlan(id, { favorite: nextValue })
  }, [savedPlans, updatePlan])

  const clearSavedPlans = useCallback(async () => {
    try {
      if (storageMode === 'supabase') {
        const client = getSupabaseClient()
        if (!client || !currentUser) {
          setError('当前未登录 Supabase，无法清空云端行程。')
          return
        }
        try {
          await clearRemoteTrips(currentUser.id)
          setSavedPlans([])
          setPlan(null)
          setError(null)
          return
        } catch (err) {
          const message = err instanceof Error ? err.message : '清空行程失败'
          setError(`云端清空失败：${message}`)
          return
        }
      } else {
        clearTrips()
        setSavedPlans([])
        setPlan(null)
        setError(null)
        return
      }
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : '清空行程失败')
    }
  }, [currentUser, storageMode])

  const testModelConnection = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const cfg = modelConfig ?? loadConfig()

    if (!cfg?.apiKey) {
      return { ok: false, message: '请先填写并保存 DeepSeek API Key。' }
    }

    try {
      const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: DEEPSEEK_MODEL,
          messages: [
            { role: 'system', content: 'You are a helpful assistant that responds shortly.' },
            { role: 'user', content: 'ping' },
          ],
          max_tokens: 5,
          temperature: 0,
        }),
      })

      if (response.ok) {
        return { ok: true, message: '连接成功，DeepSeek 接口可用。' }
      }

      const data = await response.json().catch(() => null)
      const errorMessage = data?.error?.message ?? `测试失败：${response.status}`
      return { ok: false, message: errorMessage }
    } catch (error) {
      const message = error instanceof Error ? error.message : '测试失败，出现未知错误'
      return { ok: false, message }
    }
  }, [modelConfig])

  const updateModelConfig = (cfg: ModelConfig) => {
    setModelConfig(cfg)
    saveConfig(cfg)
  }

  const updateMapConfig = useCallback((cfg: MapConfig | null) => {
    setMapConfig(cfg)
    saveMapConfig(cfg)
  }, [])

  const updateSpeechConfig = useCallback((cfg: SpeechConfig | null) => {
    setSpeechConfig(cfg)
    saveSpeechConfig(cfg)
  }, [])

  const testSpeechConfig = useCallback(async (cfg: SpeechConfig) => {
    try {
      if (!cfg.appId || !cfg.apiKey || !cfg.apiSecret) {
        return { ok: false, message: '请先填写完整的 AppID、API Key 和 API Secret。' }
      }
      const result = await testIatCredentials(cfg)
      return result
    } catch (error) {
      console.warn('[speech-config] test failed', error)
      const message = error instanceof Error ? error.message : '测试失败，出现未知错误。'
      return { ok: false, message }
    }
  }, [])

  const updateSupabaseConfig = useCallback(async (cfg: SupabaseConfig | null) => {
    setSupabaseConfig(cfg)
    saveSupabaseConfig(cfg)
    setCurrentUser(null)
    setStorageMode('guest')
    if (cfg) {
      setSavedPlans([])
      setPlan(null)
    } else {
      setSavedPlans(loadTrips())
      setPlan(null)
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const client = getSupabaseClient()
    if (!isSupabaseConfigured() || !client) {
      throw new Error('尚未配置 Supabase，无法使用账号登录。')
    }
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (error) {
      throw error
    }
    setCurrentUser(data.user ?? null)
    setStorageMode('supabase')
  }, [])

  const signUp = useCallback(async (email: string, password: string) => {
    const client = getSupabaseClient()
    if (!isSupabaseConfigured() || !client) {
      throw new Error('尚未配置 Supabase，无法注册账号。')
    }
    const { data, error } = await client.auth.signUp({ email, password })
    if (error) {
      throw error
    }
    setCurrentUser(data.user ?? null)
    setStorageMode('supabase')
    const needsVerification = !data.session
    return { needsVerification }
  }, [])

  const signOut = useCallback(async () => {
    const client = getSupabaseClient()
    if (client && isSupabaseConfigured()) {
      const { error } = await client.auth.signOut()
      if (error) {
        throw error
      }
    }
    setCurrentUser(null)
    setSavedPlans([])
    setPlan(null)
    setStorageMode('guest')
  }, [])

  const signInAsGuest = useCallback(() => {
    setCurrentUser(null)
    setStorageMode('guest')
    setSavedPlans(loadTrips())
  }, [])

  const value = useMemo<AppContextValue>(
    () => ({
      request,
      plan,
      rawResponse,
      isLoading,
      error,
      savedPlans,
      modelConfig,
      mapConfig,
      speechConfig,
      supabaseConfig,
      storageMode,
      currentUser,
      authLoading,
      setRequest,
      generate,
      overwritePlan,
      saveCurrentPlan,
      loadPlan,
      deletePlan,
      updatePlan,
      toggleFavorite,
      clearSavedPlans,
      updateModelConfig,
      updateMapConfig,
      updateSpeechConfig,
  testSpeechConfig,
      testModelConnection,
      updateSupabaseConfig,
      testSupabase: testSupabaseConnection,
      clearError: () => setError(null),
      signInAsGuest,
      signIn,
      signUp,
      signOut,
    }),
    [
      request,
      plan,
      rawResponse,
      isLoading,
      error,
      savedPlans,
      modelConfig,
      mapConfig,
      supabaseConfig,
      speechConfig,
      storageMode,
      currentUser,
      authLoading,
      saveCurrentPlan,
      loadPlan,
      deletePlan,
      testModelConnection,
      updatePlan,
      toggleFavorite,
      clearSavedPlans,
      updateSupabaseConfig,
      signIn,
      signUp,
      signOut,
      signInAsGuest,
      testSupabaseConnection,
      updateMapConfig,
      updateSpeechConfig,
      testSpeechConfig,
    ]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
