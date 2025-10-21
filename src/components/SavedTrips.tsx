import React from 'react'
import { loadTrips, deleteTrip, Trip } from '../utils/storage'
import { UI_CONFIG } from '../config'

type Props = {
  onLoad: (trip: Trip) => void
}

export default function SavedTrips({ onLoad }: Props) {
  const [trips, setTrips] = React.useState<Trip[]>([])
  const [page, setPage] = React.useState(1)
  const pageSize = UI_CONFIG.pageSize || 5
  const totalPages = Math.max(1, Math.ceil(trips.length / pageSize))

  React.useEffect(() => {
    setTrips(loadTrips())
  }, [])

  function remove(id: string) {
    deleteTrip(id)
    setTrips(loadTrips())
  }

  function exportAll() {
    const data = JSON.stringify(trips, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ai-travel-trips-${new Date().toISOString()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="saved-trips card">
      <h3>已保存的行程</h3>
      <div className="actions">
        <button onClick={exportAll} disabled={trips.length === 0}>导出全部</button>
      </div>

      {trips.length === 0 ? (
        <div>暂时无保存</div>
      ) : (
        <>
          <div className="kpi-row" style={{ marginBottom: 10 }}>
            <div className="kpi">
              <div className="value">{trips.length}</div>
              <div className="label">已保存行程</div>
            </div>
            <div className="kpi">
              <div className="value">示例 ¥{trips.length * 1000}</div>
              <div className="label">预算示例</div>
            </div>
          </div>

          <ul>
            {trips.slice((page - 1) * pageSize, page * pageSize).map((t) => (
              <li key={t.id}>
                <div>
                  <strong>{t.title || t.query}</strong>
                  <div className="meta">{new Date(t.createdAt).toLocaleString()}</div>
                </div>
                <div className="ops">
                  <button onClick={() => onLoad(t)}>加载</button>
                  <button onClick={() => remove(t.id)}>删除</button>
                </div>
              </li>
            ))}
          </ul>

          <div className="pagination">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>上一页</button>
            <div style={{ color: 'var(--muted)' }}>{page} / {totalPages}</div>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>下一页</button>
          </div>
        </>
      )}
    </div>
  )
}
