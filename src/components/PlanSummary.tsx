import type { TripPlan } from '../types'
import DestinationIntelCard from './DestinationIntelCard'
import BudgetBreakdownCard from './BudgetBreakdownCard'

interface PlanSummaryProps {
  plan: TripPlan
}

export default function PlanSummary({ plan }: PlanSummaryProps) {
  return (
    <div className="plan-summary">
      <div className="plan-summary__layout">
        <section className="plan-summary__itinerary">
          <div className="plan-summary__head">
            <div>
              <h3>{plan.destination}</h3>
              <p className="muted">
                {plan.startDate} → {plan.endDate} · {plan.travelers} 位旅客 · 预算 {plan.budget.toLocaleString('zh-CN')} 元
              </p>
              <p className="muted">兴趣偏好：{(plan.interests ?? []).join(' / ') || '通用体验'}</p>
            </div>
            {plan.highlights?.length ? (
              <div className="plan-summary__highlights">
                {plan.highlights.map((item) => (
                  <span key={item} className="highlight-chip">{item}</span>
                ))}
              </div>
            ) : null}
          </div>

          <p className="plan-summary__description">{plan.summary}</p>

          <div className="plan-days">
            {(plan.days ?? []).map((day) => (
              <article key={day.date} className="plan-day">
                <header>
                  <span className="plan-day__date">{day.date}</span>
                  <h4>{day.headline}</h4>
                  {day.summary && <p className="muted">{day.summary}</p>}
                </header>
                <ul className="plan-activities">
                  {(day.activities ?? []).map((activity, index) => (
                    <li key={`${day.date}-${index}`}>
                      <div className="activity-time">{activity.time ?? '--:--'}</div>
                      <div className="activity-body">
                        <h5>{activity.title}</h5>
                        {activity.description && <p>{activity.description}</p>}
                        <div className="activity-meta">
                          {activity.location && <span>{activity.location}</span>}
                          {activity.tips && <span>小贴士：{activity.tips}</span>}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          {plan.tips?.length ? (
            <div className="plan-tips">
              <h4>行前提醒</h4>
              <ul>
                {plan.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <aside className="plan-summary__sidebar">
          <DestinationIntelCard plan={plan} />
          <BudgetBreakdownCard plan={plan} />
        </aside>
      </div>
    </div>
  )
}
