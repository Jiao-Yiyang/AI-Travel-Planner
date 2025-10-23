import { useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'

const formatDateRange = (start: string, end: string) => {
  if (!start || !end) return '日期待定'
  return `${start} → ${end}`
}

const budgetLabel: Record<string, string> = {
  economy: '经济',
  balanced: '均衡',
  premium: '高端',
}

export default function SavedTripsPanel() {
  const { savedPlans, plan, loadPlan, deletePlan, clearSavedPlans, toggleFavorite } = useApp()
  const [keyword, setKeyword] = useState('')

  const filteredPlans = useMemo(() => {
    if (!keyword.trim()) return savedPlans
    const lower = keyword.toLowerCase()
    return savedPlans.filter((item) =>
      item.label?.toLowerCase().includes(lower) ||
      item.destination.toLowerCase().includes(lower) ||
      item.highlights?.some((tag) => tag.toLowerCase().includes(lower)) ||
      item.interests?.some((interest) => interest.toLowerCase().includes(lower))
    )
  }, [keyword, savedPlans])

  return (
    <section className="card saved-trips-panel">
      <header className="card__header">
        <div>
          <p className="card__eyebrow">收藏夹</p>
          <h2 className="card__title">已保存的行程</h2>
        </div>
        <div className="saved-trips-panel__actions">
          <input
            type="search"
            placeholder="搜索目的地或标签"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <button className="btn ghost" type="button" disabled={!savedPlans.length} onClick={clearSavedPlans}>
            清空
          </button>
        </div>
      </header>
      <div className="card__body saved-trips">
        {!savedPlans.length && <p className="placeholder">暂未保存行程，生成后可一键收藏</p>}

        {savedPlans.length > 0 && !filteredPlans.length && (
          <p className="placeholder">没有匹配的行程，尝试调整搜索关键词。</p>
        )}

        {filteredPlans.length > 0 && (
          <ul>
            {filteredPlans.map((item) => {
              const active = plan?.id === item.id
              return (
                <li key={item.id} className={active ? 'is-active' : ''}>
                  <div className="saved-trip__meta">
                    <strong>{item.label || item.destination}</strong>
                    <span className="saved-trip__destination">{item.destination}</span>
                    <span>{formatDateRange(item.startDate, item.endDate)}</span>
                    <span>{item.travelers} 人 · {budgetLabel[item.budget] ?? item.budget}</span>
                    {item.favorite && <span className="saved-trip__favorite">已收藏</span>}
                    {item.highlights?.length ? (
                      <div className="saved-trip__tags">
                        {item.highlights.slice(0, 3).map((tag) => (
                          <span key={tag}>{tag}</span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="saved-trip__actions">
                    <button type="button" onClick={() => loadPlan(item.id)} className="pill">
                      查看
                    </button>
                    <button type="button" onClick={() => toggleFavorite(item.id)} className="pill">
                      {item.favorite ? '取消收藏' : '收藏'}
                    </button>
                    <button type="button" onClick={() => deletePlan(item.id)} className="pill pill--danger">
                      删除
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
