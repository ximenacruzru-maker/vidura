// Shannon's Space: who reached their goals on the last working day (Friday on a Monday), from the goals in effect for
// each person that day against their calls (Ricochet) and premium written.
import { teamGoalDays } from '../lib/bonus'
import { mdy, money0, prevWorkday, todayPacific } from '../lib/format'
import { useAsync } from '../lib/useAsync'

export default function GoalsHit() {
  const day = prevWorkday(todayPacific())
  const d = useAsync(() => teamGoalDays(day, day), [day])
  const rows = (d.data || []).filter((r) => r.set).sort((a, b) => Number(b.met) - Number(a.met) || a.name.localeCompare(b.name))
  const hit = rows.filter((r) => r.met)
  const when = new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
  return (
    <section className="hgx goalhit" aria-label="Who hit their goals">
      <div className="hgx-head">
        <div><p className="hgx-kick">{when.toUpperCase()} · {mdy(day)}</p><h2 className="hgx-title">🎯 WHO HIT THEIR GOALS</h2></div>
        <div className="hgx-head-r"><div className="hgx-score"><span>HIT</span><b>{d.data ? `${hit.length}/${rows.length}` : '…'}</b></div></div>
      </div>
      {d.error ? <p className="hgx-msg">Couldn’t read the goals: {String((d.error as Error)?.message || d.error)}</p>
        : !d.data ? <p className="hgx-dim">Loading…</p>
        : !rows.length ? <p className="hgx-dim">Nobody had goals set for {when}.</p>
        : <ol className="gr-list goalhit-list">{rows.map((r) => (
          <li key={r.name} className={r.met ? 'won' : ''}>
            <span className="gr-rank">{r.met ? '✅' : '❌'}</span>
            <span className="gr-who"><b>{r.name}</b><small>{r.met ? 'every goal reached' : 'missed a goal'}</small></span>
            <span className="goalhit-g">
              {r.callGoal != null && <span className={r.calls >= r.callGoal ? 'ok' : ''}>📞 {r.calls}/{r.callGoal}</span>}
              {r.premGoal != null && <span className={r.premium >= r.premGoal ? 'ok' : ''}>💵 {money0(r.premium)}/{money0(r.premGoal)}</span>}
            </span>
          </li>))}</ol>}
    </section>
  )
}
