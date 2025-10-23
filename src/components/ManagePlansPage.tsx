import { useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import PlanSummary from './PlanSummary'
import type { TripPlan } from '../types'

interface EditState {
  label: string
  notes: string
}

export default function ManagePlansPage() {
  const { savedPlans, loadPlan, deletePlan, toggleFavorite, updatePlan } = useApp()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<EditState>({ label: '', notes: '' })
  const [keyword, setKeyword] = useState('')
  const [detailPlan, setDetailPlan] = useState<TripPlan | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const normalizedKeyword = keyword.trim().toLowerCase()

  const filteredPlans = useMemo(() => {
    if (!normalizedKeyword) return savedPlans
    return savedPlans.filter((plan) => {
      const tokens = [plan.label, plan.destination, plan.notes, plan.summary]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return tokens.includes(normalizedKeyword)
    })
  }, [normalizedKeyword, savedPlans])

  const favorites = useMemo(() => filteredPlans.filter((plan) => plan.favorite), [filteredPlans])
  const allPlans = filteredPlans
  const isFiltering = normalizedKeyword.length > 0

  const startEdit = (id: string) => {
    const plan = savedPlans.find((item) => item.id === id)
    if (!plan) return
    setEditingId(id)
    setDraft({
      label: plan.label || plan.destination,
      notes: plan.notes || '',
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
  }

  const submitEdit = () => {
    if (!editingId) return
    const label = draft.label.trim()
    updatePlan(editingId, {
      label: label || undefined,
      notes: draft.notes,
    })
    setEditingId(null)
  }

  const openDetail = async (id: string) => {
    setDetailLoading(true)
    setDetailError(null)
    setDetailPlan(null)
    setDetailOpen(true)
    const plan = await loadPlan(id)
    if (plan) {
      setDetailPlan(plan)
    } else {
      setDetailError('未能加载该行程，请稍后再试。')
    }
    setDetailLoading(false)
  }

  const renderList = (plans: typeof savedPlans, title: string, emptyMessage: string) => (
    <section className="card manage-card" key={title}>
      <header className="card__header">
        <div>
          <p className="card__eyebrow">{title}</p>
          <h2 className="card__title">{plans.length} 个行程</h2>
        </div>
      </header>
      <div className="card__body manage-card__body">
        {plans.length === 0 ? (
          <p className="placeholder">{emptyMessage}</p>
        ) : (
          <ul className="manage-list">
            {plans.map((plan) => {
              const isEditing = editingId === plan.id
              return (
                <li key={plan.id} className={plan.favorite ? 'is-favorite' : ''}>
                  <div className="manage-list__meta">
                    <div>
                      <strong>{plan.label || plan.destination}</strong>
                      <span>{plan.destination}</span>
                    </div>
                    <span>{plan.startDate} → {plan.endDate}</span>
                    <span>{plan.travelers} 人 · {plan.budget}</span>
                  </div>
                  {!isEditing && (
                    <div className="manage-list__actions">
                      <button type="button" className="pill" onClick={() => openDetail(plan.id)}>查看</button>
                      <button type="button" className="pill" onClick={() => startEdit(plan.id)}>编辑</button>
                      <button type="button" className={`pill ${plan.favorite ? 'pill--accent' : ''}`} onClick={() => toggleFavorite(plan.id)}>
                        {plan.favorite ? '取消收藏' : '收藏' }
                      </button>
                      <button type="button" className="pill pill--danger" onClick={() => deletePlan(plan.id)}>删除</button>
                    </div>
                  )}

                  {isEditing && (
                    <div className="manage-edit">
                      <label>
                        <span>自定义名称</span>
                        <input
                          value={draft.label}
                          onChange={(event) => setDraft((prev) => ({ ...prev, label: event.target.value }))}
                        />
                      </label>
                      <label>
                        <span>备注</span>
                        <textarea
                          rows={3}
                          value={draft.notes}
                          onChange={(event) => setDraft((prev) => ({ ...prev, notes: event.target.value }))}
                        />
                      </label>
                      <div className="manage-edit__actions">
                        <button type="button" className="btn ghost" onClick={cancelEdit}>取消</button>
                        <button type="button" className="btn" onClick={submitEdit}>保存</button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )

  return (
    <div className="manage-page">
      <header className="manage-page__intro">
        <div>
          <p className="card__eyebrow">行程中心</p>
          <h1>计划管理</h1>
          <p className="muted">查看已生成的旅行计划，支持收藏、编辑备注与删除操作。</p>
        </div>
        <div className="manage-page__toolbar">
          <label className="manage-search">
            <span>搜索行程</span>
            <input
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索目的地、名称或备注"
            />
            {keyword && (
              <button type="button" onClick={() => setKeyword('')} aria-label="清空搜索">×</button>
            )}
          </label>
          {isFiltering && (
            <span className="muted">找到 {filteredPlans.length} 个匹配行程</span>
          )}
        </div>
      </header>

      <div className="manage-page__grid">
        {renderList(
          favorites,
          '我的收藏',
          isFiltering ? '暂无符合搜索条件的收藏行程。' : '暂无收藏的行程，试试收藏常用路线。'
        )}
        {renderList(
          allPlans,
          '全部计划',
          isFiltering ? '没有找到匹配的行程，尝试调整关键字。' : '还没有保存的行程，先去生成一个吧。'
        )}
      </div>

      {detailOpen && (
        <div className="planner-modal" role="dialog" aria-modal="true">
          <div className="planner-modal__backdrop" onClick={() => setDetailOpen(false)} aria-hidden="true" />
          <article className="planner-modal__dialog card">
            <header className="card__header">
              <div>
                <p className="card__eyebrow">行程详情</p>
                <h2 className="card__title">收藏计划预览</h2>
              </div>
              <div className="planner-modal__actions">
                <button className="btn ghost" type="button" onClick={() => setDetailOpen(false)}>关闭</button>
              </div>
            </header>
            <div className="card__body planner-modal__body">
              {detailLoading && <p className="placeholder">正在加载行程详情…</p>}
              {!detailLoading && detailError && (
                <p className="form-error">⚠️ {detailError}</p>
              )}
              {!detailLoading && detailPlan && (
                <PlanSummary plan={detailPlan} />
              )}
            </div>
          </article>
        </div>
      )}
    </div>
  )
}
