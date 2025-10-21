import React from 'react'
import { loadConfig, saveConfig, ModelConfig } from '../utils/configStorage'

export default function Settings() {
  const [cfg, setCfg] = React.useState<ModelConfig>({ provider: 'openai', apiKey: '', model: 'gpt-4o' })

  React.useEffect(() => {
    const c = loadConfig()
    if (c) setCfg(c)
  }, [])

  function save() {
    saveConfig(cfg)
    alert('已保存配置')
  }

  return (
    <div className="card">
      <h3>模型配置</h3>
      <label>提供商</label>
      <select value={cfg.provider} onChange={(e) => setCfg((s) => ({ ...s, provider: e.target.value as any }))}>
        <option value="openai">OpenAI</option>
        <option value="custom">自定义 Endpoint</option>
      </select>

      {cfg.provider === 'openai' ? (
        <>
          <label>API Key</label>
          <input value={cfg.apiKey || ''} onChange={(e) => setCfg((s) => ({ ...s, apiKey: e.target.value }))} placeholder="sk-..." />
          <label>模型名称</label>
          <input value={cfg.model || ''} onChange={(e) => setCfg((s) => ({ ...s, model: e.target.value }))} placeholder="gpt-4o" />
        </>
      ) : (
        <>
          <label>自定义 Endpoint</label>
          <input value={cfg.endpoint || ''} onChange={(e) => setCfg((s) => ({ ...s, endpoint: e.target.value }))} placeholder="https://your-host/api/generate" />
        </>
      )}

      <div style={{ marginTop: 10 }}>
        <button onClick={save}>保存并确认</button>
      </div>
    </div>
  )
}
