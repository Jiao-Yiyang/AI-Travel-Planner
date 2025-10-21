import React from 'react'
import { addTrip, Trip } from '../utils/storage'
import SavedTrips from './SavedTrips'
import { v4 as uuidv4 } from 'uuid'
import { loadConfig } from '../utils/configStorage'

type Props = {
  query: string
}

function mockPlan(query: string) {
  if (!query) return null
  // very simple mock parser
  return {
    title: query,
    days: [
      { day: 1, plan: ['到达并入住', '附近餐厅用餐'] },
      { day: 2, plan: ['景点 A', '景点 B', '动漫主题餐厅'] },
    ],
    budget: '约 10000 元（示例）',
  }
}

export default function Planner({ query }: Props) {
  const [plan, setPlan] = React.useState<any | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    setPlan(null)
    setError(null)
    if (!query) return
    const cfg = loadConfig()
    if (!cfg) return

    const prompt = `请根据用户需求生成结构化旅行行程：${query}。输出 JSON 格式，包含 title, days[], budget 等字段。`

    async function callModel() {
      setLoading(true)
      try {
        if (cfg.provider === 'openai') {
          const res = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${cfg.apiKey}`,
            },
            body: JSON.stringify({ model: cfg.model || 'gpt-4o', messages: [{ role: 'user', content: prompt }], temperature: 0.7 }),
          })
          const data = await res.json()
          const content = data?.choices?.[0]?.message?.content
          if (content) {
            // 尝试解析 JSON
            try {
              const parsed = JSON.parse(content)
              setPlan(parsed)
            } catch (e) {
              setError('解析模型输出失败：返回非 JSON 内容')
              setPlan({ title: query, days: [{ day: 1, plan: [content] }], budget: '未知' })
            }
          } else {
            setError('模型未返回内容')
          }
        } else if (cfg.provider === 'custom' && cfg.endpoint) {
          const res = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) })
          const data = await res.json()
          // assume endpoint returns JSON
          setPlan(data)
        }
      } catch (e: any) {
        setError(String(e?.message || e))
      } finally {
        setLoading(false)
      }
    }

    callModel()
  }, [query])

  const cfg = loadConfig()

  if (!query) return <div className="planner card">请通过语音或文字输入旅行需求并点击“提交生成行程”</div>
  if (!cfg) return (
    <div className="planner card">
      <h3>未配置模型</h3>
      <div>请先在设置中填写模型 API Key 或自定义 endpoint，配置后即可直接生成行程。</div>
    </div>
  )

  return (
    <div className="planner card">
      {loading && <div>正在调用模型生成行程…</div>}
      {error && <div style={{ color: 'salmon' }}>{error}</div>}
      {!loading && plan && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3>行程：{plan.title || query}</h3>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div className="kpi">
                <div className="value">{plan.budget || '未知'}</div>
                <div className="label">预算</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button onClick={() => {
                  const t: Trip = { id: uuidv4(), title: plan.title || query, query: query, createdAt: new Date().toISOString(), data: plan }
                  addTrip(t)
                  alert('已保存')
                }}>保存行程</button>
              </div>
            </div>
          </div>

          <div className="days">
            {(plan.days || []).map((d: any) => (
              <div key={d.day} className="day">
                <strong>第 {d.day} 天</strong>
                <ul>
                  {(d.plan || []).map((p: any, i: number) => (<li key={i}>{p}</li>))}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
