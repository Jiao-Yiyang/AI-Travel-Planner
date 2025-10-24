import { useMemo } from 'react'
import type { TripPlan } from '../types'

interface BudgetBreakdownProps {
  plan: TripPlan
}

type BudgetCategory = {
  key: string
  ratio: number
  description: string
}

const BASE_ALLOCATION: BudgetCategory[] = [
  { key: '住宿', ratio: 0.34, description: '酒店、民宿及住宿相关费用' },
  { key: '交通', ratio: 0.2, description: '往返机票、城市内交通及接驳' },
  { key: '餐饮', ratio: 0.2, description: '餐厅、咖啡馆与小食体验' },
  { key: '体验活动', ratio: 0.16, description: '景点门票、导览、特色活动' },
  { key: '购物与杂项', ratio: 0.1, description: '纪念品及突发开销预留' },
]

const adjustAllocationByPace = (pace: TripPlan['pace']): BudgetCategory[] => {
  const adjustments: Record<TripPlan['pace'], Partial<Record<string, number>>> = {
    relaxed: { 住宿: 0.38, 餐饮: 0.22, 体验活动: 0.14 },
    balanced: {},
    packed: { 交通: 0.22, 体验活动: 0.2, 餐饮: 0.18 },
  }

  const override = adjustments[pace]
  if (!override || !Object.keys(override).length) {
    return BASE_ALLOCATION
  }

  const baselineTotal = BASE_ALLOCATION.reduce((sum, item) => sum + item.ratio, 0)
  const overrideTotal = Object.values(override).reduce((sum, value) => sum + (value ?? 0), 0)
  const remainingBaseline = BASE_ALLOCATION
    .filter((item) => !(item.key in override))
    .reduce((sum, item) => sum + item.ratio, 0)
  const remainingTarget = Math.max(baselineTotal - overrideTotal, 0)
  const scale = remainingBaseline > 0 ? remainingTarget / remainingBaseline : 0

  const warmed = BASE_ALLOCATION.map((item) => {
    const custom = override[item.key as keyof typeof override]
    if (typeof custom === 'number') {
      return { ...item, ratio: custom }
    }
    return { ...item, ratio: Number.parseFloat((item.ratio * scale).toFixed(4)) }
  })

  const total = warmed.reduce((sum, item) => sum + item.ratio, 0)
  const diff = baselineTotal - total
  if (Math.abs(diff) > 0.0001) {
    const adjustableIndex = warmed.findIndex((item) => !(item.key in override))
    if (adjustableIndex >= 0) {
      warmed[adjustableIndex] = {
        ...warmed[adjustableIndex],
        ratio: Number.parseFloat((warmed[adjustableIndex].ratio + diff).toFixed(4)),
      }
    }
  }

  return warmed
}

const percentFormat = (value: number) => `${Math.round(value * 100)}%`

const currencyFormat = (value: number) => value.toLocaleString('zh-CN', { minimumFractionDigits: 0 })

export default function BudgetBreakdownCard({ plan }: BudgetBreakdownProps) {
  const allocation = useMemo(() => adjustAllocationByPace(plan.pace), [plan.pace])
  const days = plan.days?.length ?? 1
  const travelerCount = Math.max(plan.travelers, 1)
  const perPerson = plan.budget / travelerCount
  const perDay = plan.budget / Math.max(days, 1)

  return (
    <section className="card budget-breakdown">
      <header className="card__header">
        <div>
          <p className="card__eyebrow">预算分析</p>
          <h3 className="card__title">费用拆分</h3>
        </div>
        <div className="budget-breakdown__meta">
          <span>人均预算：¥ {currencyFormat(perPerson)}</span>
          <span>每日预算：¥ {currencyFormat(perDay)}</span>
        </div>
      </header>

      <div className="card__body budget-breakdown__body">
        <ul>
          {allocation.map((item) => {
            const amount = Math.round(plan.budget * item.ratio)
            const perPersonAmount = amount / travelerCount
            return (
              <li key={item.key}>
                <div className="budget-breakdown__row">
                  <div>
                    <strong>{item.key}</strong>
                    <span className="muted">{item.description}</span>
                  </div>
                  <div className="budget-breakdown__figures">
                    <span className="budget-breakdown__primary">¥ {currencyFormat(amount)}</span>
                    <span className="muted">{percentFormat(item.ratio)}</span>
                    <span className="muted">人均 ¥ {currencyFormat(perPersonAmount)}</span>
                  </div>
                </div>
                <div className="budget-breakdown__bar">
                  <span style={{ width: percentFormat(item.ratio) }} />
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
