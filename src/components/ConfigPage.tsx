import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import type { MapConfig, ModelConfig, SpeechConfig, SupabaseConfig } from '../types'

type TestStatus = 'idle' | 'testing' | 'success' | 'error'
type EditableSpeechConfig = {
  provider: SpeechConfig['provider']
  appId: string
  apiKey: string
  apiSecret: string
  accent: string
}

const ConfigPage = () => {
  const {
    modelConfig,
    updateModelConfig,
    testModelConnection,
    supabaseConfig,
    updateSupabaseConfig,
    testSupabase,
    mapConfig,
    updateMapConfig,
    speechConfig,
    updateSpeechConfig,
    testSpeechConfig,
  } = useApp()

  const resolvedConfig = useMemo<ModelConfig>(() => ({
    apiKey: modelConfig?.apiKey ?? '',
  }), [modelConfig])

  const [localConfig, setLocalConfig] = useState<ModelConfig>(resolvedConfig)
  const [status, setStatus] = useState<TestStatus>('idle')
  const [statusMessage, setStatusMessage] = useState('')

  const resolvedSupabase = useMemo<SupabaseConfig | null>(() => {
    if (!supabaseConfig) return null
    return { ...supabaseConfig }
  }, [supabaseConfig])

  const [localSupabase, setLocalSupabase] = useState<SupabaseConfig>({
    url: resolvedSupabase?.url ?? '',
    anonKey: resolvedSupabase?.anonKey ?? '',
  })
  const [supabaseStatus, setSupabaseStatus] = useState<TestStatus>('idle')
  const [supabaseStatusMessage, setSupabaseStatusMessage] = useState('')

  const resolvedMapConfig = useMemo<MapConfig | null>(() => {
    if (!mapConfig) return null
    return { ...mapConfig }
  }, [mapConfig])

  const [localMapConfig, setLocalMapConfig] = useState<MapConfig>({
    provider: resolvedMapConfig?.provider ?? 'amap',
    amapJsKey: resolvedMapConfig?.amapJsKey ?? '',
    amapServiceKey: resolvedMapConfig?.amapServiceKey ?? '',
  })
  const [mapStatus, setMapStatus] = useState<TestStatus>('idle')
  const [mapStatusMessage, setMapStatusMessage] = useState('')

  const resolvedSpeechConfig = useMemo<SpeechConfig | null>(() => {
    if (!speechConfig) return null
    return { ...speechConfig }
  }, [speechConfig])

  const [localSpeechConfig, setLocalSpeechConfig] = useState<EditableSpeechConfig>({
    provider: resolvedSpeechConfig?.provider ?? 'xfyun',
    appId: resolvedSpeechConfig?.appId ?? '',
    apiKey: resolvedSpeechConfig?.apiKey ?? '',
    apiSecret: resolvedSpeechConfig?.apiSecret ?? '',
    accent: resolvedSpeechConfig?.accent ?? '',
  })
  const [speechStatus, setSpeechStatus] = useState<TestStatus>('idle')
  const [speechStatusMessage, setSpeechStatusMessage] = useState('')

  useEffect(() => {
    setLocalConfig(resolvedConfig)
  }, [resolvedConfig])

  useEffect(() => {
    setLocalSupabase({
      url: resolvedSupabase?.url ?? '',
      anonKey: resolvedSupabase?.anonKey ?? '',
    })
  }, [resolvedSupabase])

  useEffect(() => {
    setLocalMapConfig({
      provider: resolvedMapConfig?.provider ?? 'amap',
      amapJsKey: resolvedMapConfig?.amapJsKey ?? '',
      amapServiceKey: resolvedMapConfig?.amapServiceKey ?? '',
    })
  }, [resolvedMapConfig])

  useEffect(() => {
    setLocalSpeechConfig({
      provider: resolvedSpeechConfig?.provider ?? 'xfyun',
      appId: resolvedSpeechConfig?.appId ?? '',
      apiKey: resolvedSpeechConfig?.apiKey ?? '',
      apiSecret: resolvedSpeechConfig?.apiSecret ?? '',
      accent: resolvedSpeechConfig?.accent ?? '',
    })
  }, [resolvedSpeechConfig])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed: ModelConfig = {
      apiKey: localConfig.apiKey.trim(),
    }

    updateModelConfig(trimmed)
    setStatus('success')
    setStatusMessage('配置已保存。')
  }

  const handleTest = async () => {
    setStatus('testing')
    setStatusMessage('正在测试连接…')
    const result = await testModelConnection()
    setStatus(result.ok ? 'success' : 'error')
    setStatusMessage(result.message)
  }

  const handleSupabaseSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedUrl = localSupabase.url.trim()
    const trimmedKey = localSupabase.anonKey.trim()

    if (!trimmedUrl || !trimmedKey) {
      await updateSupabaseConfig(null)
      setSupabaseStatus('success')
      setSupabaseStatusMessage('已清除 Supabase 配置，现在以游客模式运行。')
      return
    }

    const nextConfig: SupabaseConfig = { url: trimmedUrl, anonKey: trimmedKey }
    await updateSupabaseConfig(nextConfig)
    setSupabaseStatus('success')
    setSupabaseStatusMessage('Supabase 配置已保存。')
  }

  const handleSupabaseTest = async () => {
    const trimmedUrl = localSupabase.url.trim()
    const trimmedKey = localSupabase.anonKey.trim()

    if (!trimmedUrl || !trimmedKey) {
      setSupabaseStatus('error')
      setSupabaseStatusMessage('请先填写完整的 URL 和 anon key。')
      return
    }

    setSupabaseStatus('testing')
    setSupabaseStatusMessage('正在测试 Supabase 连接…')
    const result = await testSupabase({ url: trimmedUrl, anonKey: trimmedKey })
    setSupabaseStatus(result.ok ? 'success' : 'error')
    setSupabaseStatusMessage(result.message)
  }

  const handleMapSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedJsKey = localMapConfig.amapJsKey.trim()
    const trimmedServiceKey = localMapConfig.amapServiceKey.trim()

    if (!trimmedJsKey && !trimmedServiceKey) {
      updateMapConfig(null)
      setMapStatus('success')
      setMapStatusMessage('已清除地图服务配置。将回退到默认示例地图。')
      return
    }

    const nextConfig: MapConfig = {
      provider: localMapConfig.provider,
      amapJsKey: trimmedJsKey,
      amapServiceKey: trimmedServiceKey,
    }

    updateMapConfig(nextConfig)
    setMapStatus('success')
    setMapStatusMessage('高德地图配置已保存。')
  }

  const handleMapReset = () => {
    setLocalMapConfig({
      provider: resolvedMapConfig?.provider ?? 'amap',
      amapJsKey: resolvedMapConfig?.amapJsKey ?? '',
      amapServiceKey: resolvedMapConfig?.amapServiceKey ?? '',
    })
    setMapStatus('idle')
    setMapStatusMessage('')
  }

  const handleSpeechSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedAppId = localSpeechConfig.appId.trim()
    const trimmedApiKey = localSpeechConfig.apiKey.trim()
    const trimmedApiSecret = localSpeechConfig.apiSecret.trim()
    const trimmedAccent = localSpeechConfig.accent.trim()

    if (!trimmedAppId || !trimmedApiKey || !trimmedApiSecret) {
      updateSpeechConfig(null)
      setSpeechStatus('success')
      setSpeechStatusMessage('已清除语音识别配置，现在将回退到浏览器内置方案。')
      return
    }

    const nextConfig: SpeechConfig = {
      provider: localSpeechConfig.provider,
      appId: trimmedAppId,
      apiKey: trimmedApiKey,
      apiSecret: trimmedApiSecret,
      accent: trimmedAccent || undefined,
    }

    updateSpeechConfig(nextConfig)
    setSpeechStatus('success')
    setSpeechStatusMessage('科大讯飞语音识别配置已保存。')
  }

  const handleSpeechReset = () => {
    setLocalSpeechConfig({
      provider: resolvedSpeechConfig?.provider ?? 'xfyun',
      appId: resolvedSpeechConfig?.appId ?? '',
      apiKey: resolvedSpeechConfig?.apiKey ?? '',
      apiSecret: resolvedSpeechConfig?.apiSecret ?? '',
      accent: resolvedSpeechConfig?.accent ?? '',
    })
    setSpeechStatus('idle')
    setSpeechStatusMessage('')
  }

  const handleSpeechClear = () => {
    setLocalSpeechConfig({
      provider: 'xfyun',
      appId: '',
      apiKey: '',
      apiSecret: '',
      accent: '',
    })
    updateSpeechConfig(null)
    setSpeechStatus('success')
    setSpeechStatusMessage('语音识别配置已清空。')
  }

  const handleSpeechTest = async () => {
    const trimmedAppId = localSpeechConfig.appId.trim()
    const trimmedApiKey = localSpeechConfig.apiKey.trim()
    const trimmedApiSecret = localSpeechConfig.apiSecret.trim()
    const trimmedAccent = localSpeechConfig.accent.trim()

    if (!trimmedAppId || !trimmedApiKey || !trimmedApiSecret) {
      setSpeechStatus('error')
      setSpeechStatusMessage('请先填写完整的 AppID、API Key 与 API Secret。')
      return
    }

    setSpeechStatus('testing')
    setSpeechStatusMessage('正在连接科大讯飞并校验凭据…')
    const result = await testSpeechConfig({
      provider: localSpeechConfig.provider,
      appId: trimmedAppId,
      apiKey: trimmedApiKey,
      apiSecret: trimmedApiSecret,
      accent: trimmedAccent || undefined,
    })
    setSpeechStatus(result.ok ? 'success' : 'error')
    setSpeechStatusMessage(result.message)
  }

  return (
    <div className="config-page">
      <header className="config-page__intro">
        <div>
          <p className="card__eyebrow">控制中心</p>
          <h1>配置</h1>
          <p className="muted">集中管理 DeepSeek 模型与云端存储。留空 Supabase 配置时，系统会自动切换为游客模式。</p>
        </div>
      </header>

      <div className="config-page__grid">
        <section className="card config-card">
          <header className="card__header">
            <div>
              <p className="card__eyebrow">AI 模型</p>
              <h2 className="card__title">DeepSeek 配置</h2>
            </div>
          </header>
          <div className="card__body">
            <form className="settings-form" onSubmit={handleSubmit}>
              <label>
                <span>DeepSeek API Key</span>
                <input
                  type="password"
                  placeholder="sk-..."
                  value={localConfig.apiKey}
                  onChange={(event) => setLocalConfig((prev) => ({ ...prev, apiKey: event.target.value }))}
                />
              </label>

              <div className="config-page__actions">
                <button className="btn ghost" type="button" onClick={() => setLocalConfig(resolvedConfig)}>重置</button>
                <div className="config-page__actions-right">
                  <button className="btn ghost" type="button" onClick={handleTest} disabled={status === 'testing'}>
                    {status === 'testing' ? '测试中…' : '测试链接'}
                  </button>
                  <button className="btn" type="submit">保存配置</button>
                </div>
              </div>
            </form>

            {status !== 'idle' && (
              <div className={`config-page__status config-page__status--${status}`}>
                {statusMessage}
              </div>
            )}
          </div>
        </section>

        <section className="card config-card">
          <header className="card__header">
            <div>
              <p className="card__eyebrow">云端存储</p>
              <h2 className="card__title">Supabase 配置</h2>
            </div>
          </header>
          <div className="card__body">
            <form className="settings-form" onSubmit={handleSupabaseSubmit}>
              <label>
                <span>项目 URL</span>
                <input
                  type="url"
                  placeholder="https://your-project.supabase.co"
                  value={localSupabase.url}
                  onChange={(event) => setLocalSupabase((prev) => ({ ...prev, url: event.target.value }))}
                />
              </label>
              <label>
                <span>Anon Key</span>
                <input
                  type="password"
                  placeholder="长串密钥"
                  value={localSupabase.anonKey}
                  onChange={(event) => setLocalSupabase((prev) => ({ ...prev, anonKey: event.target.value }))}
                />
              </label>

              <div className="config-page__actions">
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() => setLocalSupabase({
                    url: resolvedSupabase?.url ?? '',
                    anonKey: resolvedSupabase?.anonKey ?? '',
                  })}
                >
                  重置
                </button>
                <div className="config-page__actions-right">
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={handleSupabaseTest}
                    disabled={supabaseStatus === 'testing'}
                  >
                    {supabaseStatus === 'testing' ? '测试中…' : '测试链接'}
                  </button>
                  <button className="btn" type="submit">保存配置</button>
                </div>
              </div>
            </form>

            {supabaseStatus !== 'idle' && (
              <div className={`config-page__status config-page__status--${supabaseStatus}`}>
                {supabaseStatusMessage}
              </div>
            )}
            <p className="muted">留空并保存即可退出云端模式，仅使用游客本地存储。</p>
          </div>
        </section>

        <section className="card config-card">
          <header className="card__header">
            <div>
              <p className="card__eyebrow">地图与导航</p>
              <h2 className="card__title">高德地图配置</h2>
            </div>
          </header>
          <div className="card__body">
            <form className="settings-form" onSubmit={handleMapSubmit}>
              <label>
                <span>地图服务提供方</span>
                <select
                  value={localMapConfig.provider}
                  onChange={(event) => setLocalMapConfig((prev) => ({ ...prev, provider: event.target.value as MapConfig['provider'] }))}
                >
                  <option value="amap">高德地图</option>
                </select>
              </label>

              <label>
                <span>Web JS API Key</span>
                <input
                  type="password"
                  placeholder="请填写高德开放平台申请的 Web 端 Key"
                  value={localMapConfig.amapJsKey}
                  onChange={(event) => setLocalMapConfig((prev) => ({ ...prev, amapJsKey: event.target.value }))}
                />
              </label>

              <label>
                <span>Web 服务 Key</span>
                <input
                  type="password"
                  placeholder="用于地理编码、天气等 REST 服务的 Key"
                  value={localMapConfig.amapServiceKey}
                  onChange={(event) => setLocalMapConfig((prev) => ({ ...prev, amapServiceKey: event.target.value }))}
                />
              </label>

              <div className="config-page__actions">
                <button className="btn ghost" type="button" onClick={handleMapReset}>重置</button>
                <div className="config-page__actions-right">
                  <button className="btn" type="submit">保存配置</button>
                </div>
              </div>
            </form>

            {mapStatus !== 'idle' && (
              <div className={`config-page__status config-page__status--${mapStatus}`}>
                {mapStatusMessage}
              </div>
            )}
            <p className="muted">建议分别配置 Web JS Key（加载地图）与 Web 服务 Key（地理编码、天气）。任意一项留空将禁用对应能力。</p>
          </div>
        </section>

        <section className="card config-card">
          <header className="card__header">
            <div>
              <p className="card__eyebrow">语音输入</p>
              <h2 className="card__title">科大讯飞实时语音识别</h2>
            </div>
          </header>
          <div className="card__body">
            <form className="settings-form" onSubmit={handleSpeechSubmit}>
              <label>
                <span>服务提供方</span>
                <select
                  value={localSpeechConfig.provider}
                  onChange={(event) => setLocalSpeechConfig((prev) => ({
                    ...prev,
                    provider: event.target.value as SpeechConfig['provider'],
                  }))}
                >
                  <option value="xfyun">科大讯飞（实时语音听写）</option>
                </select>
              </label>

              <label>
                <span>App ID</span>
                <input
                  type="text"
                  placeholder="请填写控制台中的 AppID"
                  value={localSpeechConfig.appId}
                  onChange={(event) => setLocalSpeechConfig((prev) => ({ ...prev, appId: event.target.value }))}
                />
              </label>

              <label>
                <span>API Key</span>
                <input
                  type="password"
                  placeholder="语音听写服务对应的 API Key"
                  value={localSpeechConfig.apiKey}
                  onChange={(event) => setLocalSpeechConfig((prev) => ({ ...prev, apiKey: event.target.value }))}
                />
              </label>

              <label>
                <span>API Secret</span>
                <input
                  type="password"
                  placeholder="语音听写服务对应的 API Secret"
                  value={localSpeechConfig.apiSecret}
                  onChange={(event) => setLocalSpeechConfig((prev) => ({ ...prev, apiSecret: event.target.value }))}
                />
              </label>

              <label>
                <span>语音口音（可选）</span>
                <select
                  value={localSpeechConfig.accent}
                  onChange={(event) => setLocalSpeechConfig((prev) => ({ ...prev, accent: event.target.value }))}
                >
                  <option value="">普通话（默认）</option>
                  <option value="mandarin">普通话</option>
                  <option value="cantonese">粤语</option>
                  <option value="henanese">河南话</option>
                  <option value="sichuanese">四川话</option>
                  <option value="lzh">文言</option>
                </select>
              </label>

              <div className="config-page__actions">
                <button className="btn ghost" type="button" onClick={handleSpeechReset}>重置</button>
                <div className="config-page__actions-right">
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={handleSpeechTest}
                    disabled={speechStatus === 'testing'}
                  >
                    {speechStatus === 'testing' ? '测试中…' : '测试链接'}
                  </button>
                  <button className="btn ghost" type="button" onClick={handleSpeechClear}>清空配置</button>
                  <button className="btn" type="submit">保存配置</button>
                </div>
              </div>
            </form>

            {speechStatus !== 'idle' && (
              <div className={`config-page__status config-page__status--${speechStatus}`}>
                {speechStatusMessage}
              </div>
            )}
            <p className="muted">填写讯飞开放平台语音听写 WebAPI 的凭据即可启用实时语音输入。清空表单保存后，将回退到浏览器内置的 Web Speech API。</p>
          </div>
        </section>
      </div>
    </div>
  )
}

export default ConfigPage
