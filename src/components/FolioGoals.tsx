// Each producer's folio goal, every day: what they've written against the goal, where an even pace would have them today,
// how far ahead or behind, what's needed each selling day left, and the folio day by day. The Daily Huddle shows every
// active producer; a producer's own Space shows just theirs. Refreshed every minute. Goals: Settings › Producer goals.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { isAdmin } from '../lib/data'
import { folioTrack, type Track } from '../lib/folioPace'
import { mdy, money0, shortDate, todayPacific } from '../lib/format'
import { folioGoals, isProducer } from '../lib/producers'
import { useAsync } from '../lib/useAsync'
import { useSyncStamp } from '../lib/syncEvents'

const md = (iso: string) => mdy(iso).slice(0, 5)
const folioDates = (w: { start: string; end: string }) => `Folio ${shortDate(w.start, true)} – ${shortDate(w.end, true)}`
const signed = (n: number) => (n < 0 ? '−' : '+') + money0(Math.abs(n))
const WORD = { good: 'On pace', warn: 'Slightly behind', bad: 'Behind pace' }

/** `mine`: only this person's goal (nothing at all when they have none) */
export default function FolioGoals({ mine }: { mine?: string }) {
  const { me } = useAuth()
  const today = todayPacific(), synced = useSyncStamp()
  const [tick, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(t) }, [])
  const { data, error } = useAsync(() => folioGoals(today), [today, tick, synced])
  const own = mine !== undefined, w = data?.window
  const rows = !data || !w ? [] : data.people.filter((p) => !own || isProducer(mine, p.name))
    .map((p) => ({ name: p.name, t: folioTrack(p.goal, p.sales, w.start, w.end, today) })).sort((a, b) => b.t.attained - a.t.attained)
  if (own && (error ? !data : !rows.length)) return null
  const t0 = rows[0]?.t
  const body = (
    <section className="ts-feed fg" aria-label={own ? 'My folio goal' : 'Producer folio goals'}>
      <p className="ts-h">🎯 {own ? 'My folio goal' : 'Producer folio goals'} <span>{w ? folioDates(w) : ''}{t0 ? ` · selling day ${t0.dayNo} of ${t0.days} · ${t0.left} left, counting today` : ''}</span></p>
      {error && !data ? <p className="ts-none">The folio goals couldn’t load. They’ll try again in a minute.</p> : !data ? <p className="ts-none">Loading folio goals…</p>
        : !rows.length ? <p className="ts-none">{w ? 'No producer has a folio goal yet.' : 'No folio covers today.'}</p>
        : <div className="fg-grid">{rows.map((r) => <Card key={r.name} name={r.name} t={r.t} today={today} folio={w ? folioDates(w) : ''} />)}</div>}
      <p className="fg-foot">Written premium from AgencyZoom by sold date. Pace is even over the folio’s selling days (Monday–Friday, less Christmas and New Year’s Day){!own && isAdmin(me?.role) ? <> · <Link to="/settings?tab=goals">Edit goals ›</Link></> : null}</p>
    </section>
  )
  return own ? <div className="ts fg-own">{body}</div> : body
}

function Card({ name, t, today, folio }: { name: string; t: Track; today: string; folio: string }) {
  const done = t.actual >= t.goal
  // the chart's top: the goal, or their total once past it
  const top = Math.max(t.goal, t.actual)
  return (
    <article className={'fg-card ' + t.status}>
      <div className="fg-top"><b>{name}</b><span className={'fg-pill ' + t.status}>{done ? '★ Goal reached' : t.status === 'good' ? '▲ ' + (t.diff > 0.5 ? 'Ahead of pace' : WORD.good) : '▼ ' + WORD[t.status]}</span></div>
      <div className="fg-main"><strong>{money0(t.actual)}</strong><span>of {money0(t.goal)} folio goal · <b>{Math.round(t.attained)}%</b> attained</span></div>
      <p className="fg-when">{folio} · day {t.dayNo} of {t.days}</p>
      <div className="fg-bar" role="img" aria-label={`${Math.round(t.attained)}% of the goal; an even pace is ${Math.round((t.expected / t.goal) * 100)}%`}>
        <i style={{ width: Math.min(100, t.attained) + '%' }} /><u style={{ left: Math.min(100, (t.expected / t.goal) * 100) + '%' }} /></div>
      <dl className="fg-nums">
        <div><dt>Folio pace by today</dt><dd>{money0(t.expected)}</dd></div>
        <div><dt>{t.diff >= 0 ? 'Ahead' : 'Behind'}</dt><dd className={'fg-' + t.status}>{signed(t.diff)} <small>{t.diffPct < 0 ? '−' : '+'}{Math.abs(Math.round(t.diffPct))}%</small></dd></div>
        <div><dt>Needed per folio day left</dt><dd>{t.perDay == null ? '—' : done ? '$0' : money0(Math.ceil(t.perDay))}</dd></div>
      </dl>
      <div className="fg-chart" role="img" aria-label={`Running total by day against the even pace; now ${money0(t.actual)}, expected ${money0(t.expected)}`}>
        {t.series.map((d) => (
          <span key={d.day} className={'fg-col' + (d.future ? ' future' : ' ' + d.status) + (d.day === today ? ' today' : '')} title={d.future ? `${md(d.day)} · pace ${money0(d.expected)}` : `${md(d.day)} · ${money0(d.written)} written · ${money0(d.total)} total · pace ${money0(d.expected)} · ${signed(d.diff)}`}>
            {!d.future && <i style={{ height: Math.max(d.total ? 2 : 0, (d.total / top) * 100) + '%' }} />}<u style={{ bottom: Math.min(99, (d.expected / top) * 100) + '%' }} /></span>))}
      </div>
      <div className="fg-axis"><span>{md(t.series[0]?.day || '')}</span><span><i /> running total <u /> even pace</span><span>{md(t.series[t.series.length - 1]?.day || '')}</span></div>
      <details className="fg-days"><summary>Day by day</summary>
        <div className="tbl-wrap"><table className="hd-tbl"><thead><tr><th>Day</th><th className="r">Written</th><th className="r">Total</th><th className="r">Pace</th><th className="r">+/−</th></tr></thead>
          <tbody>{t.series.filter((d) => !d.future).reverse().map((d) => (
            <tr key={d.day}><td className="strong">{new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric', timeZone: 'UTC' })}</td><td className="r">{d.written ? money0(d.written) : '—'}</td><td className="r">{money0(d.total)}</td><td className="r">{money0(d.expected)}</td><td className={'r fg-' + d.status}>{signed(d.diff)}</td></tr>))}</tbody></table></div>
      </details>
    </article>
  )
}
