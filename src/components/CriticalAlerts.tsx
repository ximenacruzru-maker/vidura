// Critical Alerts on the Daily Huddle Report: the Service Center tickets in AgencyZoom that can cost a client their
// policy — what's open, what's due, and what was really resolved since the last huddle. Always as of now, whatever day
// the rest of the report shows. Read-only: tickets are worked and closed in AgencyZoom.
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth'
import { mdy, money2, timeAgo, todayPacific } from '../lib/format'
import { ALERT_CATEGORIES, daysOpen, dueState, lastHuddle, loadCriticalAlerts, refreshTickets, RESOLVED_DAYS, summarize, type ServiceTicket } from '../lib/serviceTickets'
import { useAsync } from '../lib/useAsync'

const first = (n: string) => n.trim().split(/\s+/)[0]

export default function CriticalAlerts() {
  const { me } = useAuth()
  const [tick, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 5 * 60 * 1000); return () => clearInterval(t) }, [])
  const { data, error } = useAsync(loadCriticalAlerts, [tick])
  const [cat, setCat] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null)
  const today = todayPacific(), since = lastHuddle(today)
  const s = useMemo(() => summarize(data?.alerts || [], today, since), [data, today, since])

  const refresh = async () => {
    setBusy(true); setMsg(null)
    try {
      const r = await refreshTickets()
      setMsg({ bad: false, text: r.recent ? 'Already read in the last minute' : 'Up to date with AgencyZoom' })
    } catch (e) { setMsg({ bad: true, text: 'Couldn’t refresh: ' + ((e as Error)?.message || 'unknown error') }) }
    setBusy(false); setTick((n) => n + 1)
  }

  const sinceDay = new Date(since).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/Los_Angeles' })
  const hours = data?.syncedAt ? (Date.now() - Date.parse(data.syncedAt)) / 3600000 : null
  const quiet = [0, 1, 6].includes(new Date(today + 'T12:00:00Z').getUTCDay()) // nothing syncs over a weekend
  const stale = hours != null && hours > (quiet ? 72 : 26)
  const head = (
    <div className="ca-head">
      <h2 className="ts-h">🚨 Critical Alerts <span>AgencyZoom Service Center · now</span></h2>
      <div className="ca-sync">
        {msg ? <span role="status" className={msg.bad ? 'ca-bad' : ''}>{msg.text}</span>
          : data?.syncError ? <span className="ca-bad" title={data.syncError}>Last read failed · showing {data.syncedAt ? timeAgo(data.syncedAt) : 'nothing yet'}</span>
          : data ? <span className={stale ? 'ca-warn' : ''}>{data.syncedAt ? `Synced ${timeAgo(data.syncedAt)}` : 'Not synced yet'}</span> : null}
        {me?.agency?.agencyzoom_sync && <button type="button" className="ts-tv" onClick={refresh} disabled={busy}>{busy ? 'Refreshing…' : '↻ Refresh now'}</button>}
      </div>
    </div>
  )
  // its own problem never takes the rest of the huddle report down
  if (error && !data) return <section className="ts-feed ca">{head}<p className="ts-none">Critical Alerts couldn’t load: {(error as { message?: string })?.message || 'unknown error'}</p></section>
  if (!data) return <section className="ts-feed ca">{head}<p className="ts-none">Loading alerts…</p></section>

  const cats = [...ALERT_CATEGORIES, ...[...s.by.keys()].filter((c) => !ALERT_CATEGORIES.includes(c))]
  const rows = [...s.open, ...s.resolved].filter((t) => !cat || t.alert_category === cat)
  return (
    <section className="ts-feed ca">
      {head}
      <div className="ts-kpis ca-kpis">
        <div className="ts-k"><span>Total open critical alerts</span><b>{s.open.length}</b><em>{s.open.length - s.working} new, not started</em></div>
        <div className="ts-k"><span>In progress</span><b>{s.working}</b><em>being worked</em></div>
        <div className={'ts-k' + (s.over ? ' ca-over' : s.soon ? ' warn' : '')}><span>Overdue / due in 7 days</span>
          <b><i className={s.over ? 'over' : ''}>{s.over}</i> / <i className={s.soon ? 'soon' : ''}>{s.soon}</i></b><em>{s.over} overdue · {s.soon} due within 7 days</em></div>
        <div className={'ts-k' + (s.confirmed ? ' good' : '')}><span>Resolved since last huddle</span><b>{s.confirmed}</b>
          <em>with a confirmed outcome · since {sinceDay} 10 AM{s.unconfirmed ? <span className="ca-warn ca-un">{s.unconfirmed} more closed without one</span> : null}</em></div>
      </div>
      <div className="ca-cats" role="group" aria-label="Filter by category">
        {cats.map((c) => { const n = s.by.get(c) || { open: 0, over: 0 }; return (
          <button key={c} type="button" className={(cat === c ? 'on' : '') + (n.open ? '' : ' zero')} aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
            {c} <b>{n.open}</b>{n.over ? <small>{n.over} overdue</small> : null}
          </button>) })}
      </div>
      {rows.length ? <Tickets rows={rows} today={today} /> : <p className="ts-none">{!data.syncedAt ? 'Nothing has been read from AgencyZoom yet.' : cat ? `No ${cat} alerts open, or resolved in the last ${RESOLVED_DAYS} days.` : `No critical alerts open in AgencyZoom, and none resolved in the last ${RESOLVED_DAYS} days.`}</p>}
      {data.other.length > 0 && <details className="ca-other">
        <summary>{data.other.length} other open service request{data.other.length === 1 ? '' : 's'} in AgencyZoom, not counted as critical</summary>
        <Tickets rows={data.other} today={today} />
      </details>}
    </section>
  )
}

function Tickets({ rows, today }: { rows: ServiceTicket[]; today: string }) {
  return (
    <div className="tbl-wrap ca-tbl"><table className="hd-tbl">
      <thead><tr><th>Client · policy</th><th>Alert · due</th><th>Owner</th><th>Status</th><th>Confirmed outcome · next step</th></tr></thead>
      <tbody>{rows.map((t) => <Row key={t.ticket_id} t={t} today={today} />)}</tbody>
    </table></div>
  )
}

function Row({ t, today }: { t: ServiceTicket; today: string }) {
  const due = dueState(t, today), n = daysOpen(t, today), done = t.status === 'Resolved'
  return (
    <tr className={due === 'over' ? 'ca-r-over' : due === 'soon' ? 'ca-r-soon' : ''}>
      <td className="strong">{t.client}{t.subject ? <div className="muted">{t.subject}</div> : null}</td>
      <td>{t.alert_category || t.az_category || 'Service request'}<div className={due === 'over' ? 'ca-bad' : due === 'soon' ? 'ca-warn' : 'muted'}>
        {t.due_date ? `${due === 'over' ? 'Overdue · ' : 'Due '}${mdy(t.due_date)}` : 'No due date'}{t.amount_due ? ` · ${money2(t.amount_due)}` : ''}</div></td>
      <td>{t.owner ? first(t.owner) : <span className="ca-warn">Unassigned</span>}{t.owner && t.owner_active === false && !done ? <div className="ca-warn">no longer active</div> : null}</td>
      <td><span className={'hd-pill' + (done ? ' k-save' : t.status === 'New' ? ' ca-new' : '')}>{t.status}</span>
        <div className="muted">{n == null ? '' : done ? `closed in ${n} day${n === 1 ? '' : 's'}` : `${n} day${n === 1 ? '' : 's'} open`}</div></td>
      <td className="ca-note">{t.outcome_confirmed
        ? <div className="up">✓ {t.outcome || t.resolution}</div>
        : done ? <div className="ca-warn">No confirmed outcome{t.resolution ? ` · closed as ${t.resolution}` : ''}{t.outcome ? <div className="muted">{t.outcome}</div> : null}</div>
        : t.outcome ? <div className="muted">Not confirmed: {t.outcome}</div> : null}
        {!done && (t.next_step ? <div>Next: {t.next_step}</div> : t.description ? <div className="muted">{t.description}</div> : <div className="ca-warn">No next step written</div>)}</td>
    </tr>
  )
}
