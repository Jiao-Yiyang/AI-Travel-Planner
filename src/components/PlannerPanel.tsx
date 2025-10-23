import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import type { DestinationSelection, PlannerRequest, TripPlan, TripDay } from '../types'
import SpeechInput from './SpeechInput'
import PlanSummary from './PlanSummary'
import DestinationPickerMap from './DestinationPickerMap'

const interestPresets = ['美食', '艺术文化', '自然风光', '亲子', '夜生活', '小众体验', '购物', '户外探险', '建筑设计']

const paces: Array<{ value: PlannerRequest['pace']; label: string }> = [
  { value: 'relaxed', label: '松弛节奏' },
  { value: 'balanced', label: '均衡探索' },
  { value: 'packed', label: '高强度安排' },
]

const budgetPresets = [3000, 8000, 15000, 30000]

const MS_PER_DAY = 1000 * 60 * 60 * 24

const extractDestinationFromPrompt = (prompt: string): string | null => {
  if (!prompt) return null
  const normalized = prompt.trim()
  if (!normalized) return null

  const patterns: Array<RegExp> = [
    /(?:想去|想到|准备去|计划去|希望去|打算去|安排去|去往|前往|旅行到|出发去|飞往)([^，。,\.、!！?？;；]{1,12})/,
    /去\s*([A-Za-z]+(?:\s+[A-Za-z]+)?)/i,
  ]

  for (const pattern of patterns) {
    const match = normalized.match(pattern)
    if (match?.[1]) {
      const candidate = match[1].split(/[，。,\.、!！?？;；\s]/)[0]?.trim()
      if (candidate) return candidate
    }
  }

  const tokens = normalized
    .split(/[，。,\.、!！?？;；\s]/)
    .map((item) => item.trim())
    .filter(Boolean)

  if (!tokens.length) return null

  const chineseToken = tokens.find((item) => /[\u4E00-\u9FFF]/.test(item))
  if (chineseToken) return chineseToken

  const latinToken = tokens.find((item) => /^[A-Za-z][A-Za-z\s-]{1,30}$/.test(item))
  if (latinToken) return latinToken.trim()

  return tokens[0] || null
}

type PlannerFormState = {
  destination: string
  startDate: string
  endDate: string
  travelers: string
  budget: string
  interests: string[]
  pace: PlannerRequest['pace'] | ''
  notes: string
}

const createRandomId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).slice(2)
}

const ensureDateISO = (value: string | undefined, fallback: Date) => {
  if (!value) return fallback.toISOString().split('T')[0]
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return fallback.toISOString().split('T')[0]
  }
  return parsed.toISOString().split('T')[0]
}

const buildFallbackPlan = (request: PlannerRequest): TripPlan => {
  const today = new Date()
  const destination = request.destination || '灵感待定目的地'
  const startDate = ensureDateISO(request.startDate, today)
  const endBase = request.endDate ? new Date(request.endDate) : new Date(today.getTime() + MS_PER_DAY)
  if (Number.isNaN(endBase.getTime()) || endBase < new Date(startDate)) {
    endBase.setTime(new Date(startDate).getTime() + MS_PER_DAY)
  }
  const endDate = endBase.toISOString().split('T')[0]
  const start = new Date(startDate)
  const end = new Date(endDate)
  const rawDiff = Math.max(1, Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1)

  const notes = request.notes || request.freeformPrompt || '未提供额外说明'
  const interests = request.interests.length ? request.interests : ['自由探索']
  const pace = request.pace || 'balanced'
  const budget = request.budget && request.budget > 0 ? request.budget : 10000
  const travelers = request.travelers && request.travelers > 0 ? request.travelers : 2

  const days: TripDay[] = Array.from({ length: rawDiff }).map((_, index) => {
    const date = new Date(start)
    date.setDate(date.getDate() + index)
    return {
      date: date.toISOString().split('T')[0],
      headline: `${destination} · 第 ${index + 1} 天`,
      summary: '占位行程：根据模型配置后可生成更精准的每日安排。',
      activities: [
        {
          time: '上午',
          title: '灵感探索',
          description: '围绕核心街区体验当地文化，记录想去的地点。',
        },
        {
          time: '下午',
          title: '自选活动',
          description: '依据个人兴趣安排活动，可使用地图导航探索热门路线。',
        },
        {
          time: '晚上',
          title: '风味体验',
          description: '挑选一家口碑不错的餐厅或夜间活动结束一天行程。',
        },
      ],
    }
  })

  return {
    id: createRandomId(),
    destination,
    startDate,
    endDate,
    travelers,
    budget,
    interests,
    pace,
    notes,
    summary: `${destination} ${rawDiff} 天行程（占位示例）`,
    highlights: ['配置 AI 模型后可生成专属行程规划'],
    days,
    tips: ['请在配置页填写 DeepSeek API Key 后重新生成行程。', '可结合语音描述补充更详细的偏好。'],
    createdAt: new Date().toISOString(),
    mapCenter: request.selectedLocation?.coordinates,
  }
}

const createInitialFormState = (): PlannerFormState => ({
  destination: '',
  startDate: '',
  endDate: '',
  travelers: '',
  budget: '',
  interests: [],
  pace: '',
  notes: '',
})

const buildPlannerRequestFromForm = (
  form: PlannerFormState,
  speechPrompt?: string,
  selectedLocation?: DestinationSelection | null
): PlannerRequest => {
  const today = new Date()
  const startDate = form.startDate || today.toISOString().split('T')[0]
  const endFallback = new Date(today.getTime() + MS_PER_DAY * 3)
  const endDate = form.endDate || endFallback.toISOString().split('T')[0]
  const travelers = Number.parseInt(form.travelers, 10)
  const budget = Number.parseInt(form.budget, 10)
  const trimmedSpeech = speechPrompt?.trim()
  const structuredSelections: string[] = []

  const manualDestination = form.destination.trim()
  if (manualDestination) {
    structuredSelections.push(`目的地：${manualDestination}`)
  }
  if (selectedLocation) {
    structuredSelections.push(
      `地图选点：${selectedLocation.name}（${selectedLocation.coordinates.lng.toFixed(4)}, ${selectedLocation.coordinates.lat.toFixed(4)}）`
    )
  }
  if (form.startDate) {
    structuredSelections.push(`出发日期：${form.startDate}`)
  }
  if (form.endDate) {
    structuredSelections.push(`结束日期：${form.endDate}`)
  }
  if (form.travelers) {
    structuredSelections.push(`同行人数：${form.travelers}`)
  }
  if (form.budget) {
    structuredSelections.push(`预算：${form.budget}`)
  }
  if (form.interests.length) {
    structuredSelections.push(`兴趣偏好：${form.interests.join('、')}`)
  }
  if (form.pace) {
    const paceMap: Record<PlannerRequest['pace'], string> = {
      relaxed: '松弛节奏',
      balanced: '均衡探索',
      packed: '高强度安排',
    }
    structuredSelections.push(`行程节奏：${paceMap[form.pace as PlannerRequest['pace']] ?? form.pace}`)
  }
  if (form.notes.trim()) {
    structuredSelections.push(`补充说明：${form.notes.trim()}`)
  }

  let destinationName = selectedLocation?.name ?? manualDestination
  if (!destinationName && trimmedSpeech) {
    const inferred = extractDestinationFromPrompt(trimmedSpeech)
    if (inferred) {
      destinationName = inferred
    }
  }

  const structuredSummary = structuredSelections.length
    ? `额外选项（若与语音描述冲突请以语音为准）：${structuredSelections.join('；')}`
    : ''

  const combinedPrompt = trimmedSpeech
    ? [trimmedSpeech, structuredSummary].filter(Boolean).join('\n\n')
    : undefined

  return {
    destination: destinationName || '未指定目的地',
    startDate,
    endDate,
    travelers: Number.isFinite(travelers) && travelers > 0 ? travelers : 2,
    budget: Number.isFinite(budget) && budget > 0 ? budget : 10000,
    interests: form.interests,
    pace: form.pace || 'balanced',
    notes: form.notes.trim(),
    freeformPrompt: combinedPrompt,
    selectedLocation: selectedLocation ?? undefined,
  }
}

export default function PlannerPanel() {
  const {
    plan,
    isLoading,
    error,
    generate,
    saveCurrentPlan,
    rawResponse,
    clearError,
    modelConfig,
  } = useApp()

  const [form, setForm] = useState<PlannerFormState>(() => createInitialFormState())
  const [speechNotes, setSpeechNotes] = useState('')
  const [selectedLocation, setSelectedLocation] = useState<DestinationSelection | null>(null)
  const [isModalOpen, setModalOpen] = useState(false)
  const [previewPlan, setPreviewPlan] = useState<TripPlan | null>(plan ?? null)
  const [modalMessage, setModalMessage] = useState<string | null>(null)
  const [pendingRequest, setPendingRequest] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null)
  const closeTimerRef = useRef<number | null>(null)

  const tripDuration = useMemo(() => {
    if (!form.startDate || !form.endDate) return null
    const start = new Date(form.startDate)
    const end = new Date(form.endDate)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
    return Math.max(1, Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1)
  }, [form.startDate, form.endDate])

  useEffect(() => {
    if (!isLoading && plan) {
      setPreviewPlan(plan)
      if (pendingRequest) {
        setModalMessage(null)
        setPendingRequest(false)
      }
    }
  }, [plan, isLoading, pendingRequest])

  useEffect(() => {
    if (!isLoading && pendingRequest && error) {
      setModalMessage(error)
      setPendingRequest(false)
    }
  }, [error, isLoading, pendingRequest])

  const runPlanner = async (payload: PlannerRequest) => {
    const hasModel = Boolean(modelConfig?.apiKey)

    if (!hasModel) {
      setPreviewPlan(buildFallbackPlan(payload))
      setModalMessage('尚未配置 DeepSeek API Key，以下为示例行程。前往“配置”页填写后可生成真实规划。')
      setModalOpen(true)
      return
    }

    clearError()
    setPendingRequest(true)
    setModalMessage(null)
    setPreviewPlan(null)
    setModalOpen(true)

    await generate(payload)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await runPlanner(buildPlannerRequestFromForm(form, speechNotes || undefined, selectedLocation))
  }

  const handleSpeechSubmit = (text: string) => {
    const trimmed = text.trim()
    setSpeechNotes(trimmed)
  }

  const toggleInterest = (interest: string) => {
    setForm((prev) => {
      const exists = prev.interests.includes(interest)
      return {
        ...prev,
        interests: exists ? prev.interests.filter((item) => item !== interest) : [...prev.interests, interest],
      }
    })
  }

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
    }
  }, [])

  const handleCloseModal = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setModalOpen(false)
    setModalMessage(null)
    setPendingRequest(false)
    setIsSaving(false)
    setSaveFeedback(null)
  }

  const handleSavePlan = async () => {
    if (isSaving) return
    setIsSaving(true)
    const result = await saveCurrentPlan()
    setIsSaving(false)

    if (!result) return

    if (result.ok) {
      setModalMessage(null)
      setSaveFeedback('保存成功')
      closeTimerRef.current = window.setTimeout(() => {
        setModalOpen(false)
        setSaveFeedback(null)
        closeTimerRef.current = null
      }, 1200)
    } else if (result.message) {
      setModalMessage(result.message)
    }
  }

  const canSave = Boolean(plan && previewPlan && plan.id === previewPlan.id)
  return (
    <section className="planner-panel">
      <section className="card planner-panel__form">
        <header className="card__header">
          <div>
            <p className="card__eyebrow">智能行程生成器</p>
            <h2 className="card__title">描述你的理想旅行，我们来规划</h2>
          </div>
        </header>

        <div className="card__body planner-panel__body">
          <div className="planner-panel__speech">
            <SpeechInput
              onSubmit={handleSpeechSubmit}
              onSpeechChange={(value) => setSpeechNotes(value)}
            />
            {speechNotes && (
              <p className="muted speech-preview">语音描述已记录，提交表单时将优先使用：{speechNotes}</p>
            )}
          </div>

          <DestinationPickerMap
            value={selectedLocation}
            onSelect={(selection) => {
              setSelectedLocation(selection)
              if (selection) {
                setForm((prev) => ({ ...prev, destination: selection.name }))
              }
            }}
          />

          <form id="planner-form" className="planner-form" onSubmit={handleSubmit}>
            <div className="form-grid">
              <label>
                <span>目的地 / 城市</span>
                <input
                  type="text"
                  value={form.destination}
                  onChange={(event) => {
                    const value = event.target.value
                    setForm((prev) => ({ ...prev, destination: value }))
                    if (selectedLocation && value.trim() !== selectedLocation.name) {
                      setSelectedLocation(null)
                    }
                  }}
                  placeholder="例如：东京 / Paris / 冰岛环岛"
                />
              </label>

              <label>
                <span>出发日期</span>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(event) => setForm((prev) => ({ ...prev, startDate: event.target.value }))}
                />
              </label>

              <label>
                <span>结束日期</span>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(event) => setForm((prev) => ({ ...prev, endDate: event.target.value }))}
                  min={form.startDate}
                />
              </label>

              <label>
                <span>同行人数</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.travelers}
                  onChange={(event) => setForm((prev) => ({ ...prev, travelers: event.target.value }))}
                />
              </label>
            </div>

            <label className="budget-field">
              <span>整体预算（人民币）</span>
              <div className="budget-field__control">
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={form.budget}
                  onChange={(event) => setForm((prev) => ({ ...prev, budget: event.target.value }))}
                  placeholder="请输入整体预算金额"
                />
                <div className="chip-row">
                  {budgetPresets.map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={`chip ${form.budget === String(value) ? 'is-active' : ''}`}
                      onClick={() => setForm((prev) => ({ ...prev, budget: String(value) }))}
                    >
                      {value.toLocaleString('zh-CN')} 元
                    </button>
                  ))}
                </div>
              </div>
            </label>

            <div className="form-inline">
              <div className="form-group">
                <span>节奏设置</span>
                <div className="chip-row">
                  {paces.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`chip ${form.pace === option.value ? 'is-active' : ''}`}
                      onClick={() => setForm((prev) => ({ ...prev, pace: option.value }))}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="form-group">
              <span>兴趣标签</span>
              <div className="chip-row">
                <button
                  type="button"
                  className="chip"
                  onClick={() => setForm((prev) => ({ ...prev, interests: [] }))}
                >
                  无偏好
                </button>
                {interestPresets.map((interest) => (
                  <button
                    key={interest}
                    type="button"
                    className={`chip ${form.interests.includes(interest) ? 'is-active' : ''}`}
                    onClick={() => toggleInterest(interest)}
                  >
                    {interest}
                  </button>
                ))}
              </div>
            </div>

            <label>
              <span>补充说明</span>
              <textarea
                rows={3}
                value={form.notes}
                placeholder="可描述饮食禁忌、交通限制、必须安排的活动等"
                onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              />
            </label>

            <div className="planner-form__footer">
              <span className="muted">{tripDuration ? `行程时长约 ${tripDuration} 天` : '填写出发和结束日期后自动计算行程天数'}</span>
              <button className="btn" type="submit" disabled={isLoading && pendingRequest}>
                {isLoading && pendingRequest ? '生成中…' : '生成行程'}
              </button>
            </div>
          </form>

          {error && !isModalOpen && (
            <p className="form-error">
              ⚠️ {error}
              <button type="button" onClick={clearError} className="link-btn">知道了</button>
            </p>
          )}
        </div>
      </section>

      {isModalOpen && (
        <div className="planner-modal" role="dialog" aria-modal="true">
          <div className="planner-modal__backdrop" onClick={handleCloseModal} aria-hidden="true" />
          <article className="planner-modal__dialog card">
            <header className="card__header">
              <div>
                <p className="card__eyebrow">AI 规划预览</p>
                <h2 className="card__title">行程概览</h2>
              </div>
              <div className="planner-modal__actions">
                <button className="btn ghost" onClick={handleCloseModal} type="button">关闭</button>
                <button className="btn" type="button" onClick={handleSavePlan} disabled={!canSave || isSaving}>
                  {isSaving ? '保存中…' : canSave ? '保存' : '等待生成'}
                </button>
              </div>
            </header>

            <div className="card__body planner-modal__body">
              {pendingRequest && isLoading && (
                <div className="loading-block">
                  <span className="spinner" aria-hidden="true" />
                  <p className="placeholder">正在打造你的旅行体验，请稍候…</p>
                </div>
              )}

              {modalMessage && (
                <div className="planner-modal__message">
                  <p>{modalMessage}</p>
                </div>
              )}

              {!pendingRequest && !modalMessage && !previewPlan && !isLoading && (
                <p className="placeholder">暂无行程，请先提交旅行需求。</p>
              )}

              {previewPlan && <PlanSummary plan={previewPlan} />}
            </div>
          </article>
        </div>
      )}
      {saveFeedback && (
        <div className="toast toast--success" role="status" aria-live="polite">
          {saveFeedback}
        </div>
      )}
    </section>
  )
}
