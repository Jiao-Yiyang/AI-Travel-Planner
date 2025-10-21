import React from 'react'

type Props = {
  initialText?: string
  onGenerate: (query: string) => void
}

export default function TripForm({ initialText = '', onGenerate }: Props) {
  const [destination, setDestination] = React.useState('')
  const [days, setDays] = React.useState('')
  const [budget, setBudget] = React.useState('')
  const [people, setPeople] = React.useState('')
  const [prefs, setPrefs] = React.useState('')

  React.useEffect(() => {
    if (!initialText) return
    // A simple parse attempt from initialText - just fill destination as the whole text for now
    setDestination(initialText)
  }, [initialText])

  function submit() {
    const q = `${destination} ${days ? days + '天' : ''} ${budget ? '预算' + budget : ''} ${people ? people + '人' : ''} ${prefs}`
    onGenerate(q.trim())
  }

  return (
    <div className="trip-form">
      <label>目的地</label>
      <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="城市或国家" />

      <label>天数</label>
      <input value={days} onChange={(e) => setDays(e.target.value)} placeholder="例如：5" />

      <label>预算（元）</label>
      <input value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="例如：10000" />

      <label>同行人数</label>
      <input value={people} onChange={(e) => setPeople(e.target.value)} placeholder="例如：2" />

      <label>偏好</label>
      <input value={prefs} onChange={(e) => setPrefs(e.target.value)} placeholder="例如：美食, 动漫" />

      <div className="actions">
        <button className="btn" onClick={submit}>生成行程</button>
      </div>
    </div>
  )
}
