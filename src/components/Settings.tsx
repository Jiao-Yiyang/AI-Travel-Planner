import React from 'react'
import { loadConfig, saveConfig } from '../utils/configStorage'
import type { ModelConfig } from '../types'

export default function Settings() {
  const [cfg, setCfg] = React.useState<ModelConfig>({ apiKey: '' })

  React.useEffect(() => {
    const c = loadConfig()
    if (c) setCfg(c)
  }, [])

  function save() {
    saveConfig(cfg)
    alert('已保存配置')
  }

  return (
    <div id="settings" className="card">
      <h3>DeepSeek 配置</h3>
      <label>API Key</label>
      <input value={cfg.apiKey} onChange={(e) => setCfg({ apiKey: e.target.value })} placeholder="sk-..." />

      <div style={{ marginTop: 10 }}>
        <button onClick={save}>保存并确认</button>
      </div>
    </div>
  )
}
