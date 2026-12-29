// Settings › Producer goals (owner and admins): each person's folio premium goal, who is in active production, and the
// folio dates the goals run over.
import { useState } from 'react'
import { getTeam } from '../lib/data'
import { mdy, todayPacific } from '../lib/format'
import { goalWindow, isProducer, producerSettings, saveGoalWindow, saveProducer, type ProducerSetting } from '../lib/producers'
import { useAsync } from '../lib/useAsync'
import { ErrorBox, Loading, Panel } from './ui'

type Draft = { goal: string; active: boolean }
export default function ProducerGoals() {
  const today = todayPacific()
  const [tick, setTick] = useState(0)
  const { data, error } = useAsync(async () => {
    const [list, team, window] = await Promise.all([producerSettings(), getTeam(), goalWindow(today)])
    const people: ProducerSetting[] = [...list]
    for (const s of team) {
      const n = (s.producer_name || s.display_name || '').trim()
      if (n && s.role !== 'owner' && s.role !== 'new_hire' && !people.some((p) => isProducer(n, p.name))) people.push({ name: n, folio_goal: null, active: true, inactive_from: null })
    }
    return { people: people.sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)), window }
  }, [tick, today])
  const [edits, setEdits] = useState<Record<string, Draft>>({}), [dates, setDates] = useState<{ start: string; end: string } | null>(null)
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const draft = (p: ProducerSetting): Draft => edits[p.name] || { goal: p.folio_goal == null ? '' : String(p.folio_goal), active: p.active }
  const set = (p: ProducerSetting, d: Partial<Draft>) => { setMsg(''); setEdits((x) => ({ ...x, [p.name]: { ...draft(p), ...d } })) }
  const w = dates || data.window || { start: '', end: '' }
  const save = async () => {
    const rows: ProducerSetting[] = []
    for (const p of data.people) {
      if (!edits[p.name]) continue
      const d = draft(p), text = d.goal.replace(/[$,\s]/g, ''), goal = text ? Number(text) : null
      if (goal != null && !(goal > 0)) { setMsg(`${p.name}’s goal needs to be a dollar amount, or blank for no goal.`); return }
      rows.push({ name: p.name, folio_goal: goal, active: d.active, inactive_from: d.active ? null : p.inactive_from || today })
    }
    if (dates && !(dates.start && dates.end > dates.start)) { setMsg('The folio’s last day needs to be after its first.'); return }
    setBusy(true); setMsg('Saving…')
    try {
      for (const r of rows) await saveProducer(r)
      if (dates) await saveGoalWindow(dates, data.window?.start || null)
      setEdits({}); setDates(null); setTick((n) => n + 1); setMsg('Saved.')
    } catch (e) { setMsg('Not saved: ' + ((e as Error)?.message || String(e))) } finally { setBusy(false) }
  }
  return (
    <Panel title="Producer folio goals" sub="Written premium each producer aims for in a folio. Shown on the Daily Huddle and in each producer’s own Space.">
      <div className="pg-dates">
        <label>Folio starts<input type="date" className="fld" value={w.start} onChange={(e) => { setMsg(''); setDates({ ...w, start: e.target.value }) }} /></label>
        <label>Folio ends<input type="date" className="fld" value={w.end} onChange={(e) => { setMsg(''); setDates({ ...w, end: e.target.value }) }} /></label>
        <p className="sub">The goals follow the folio on file. Dates changed here apply to the goals only, not to commissions or payroll.</p>
      </div>
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Who</th><th>Folio goal ($)</th><th>In active production</th></tr></thead>
        <tbody>{data.people.map((p) => { const d = draft(p); return (
          <tr key={p.name}><td className="strong">{p.name}</td>
            <td><input className="fld pg-goal" inputMode="decimal" placeholder="No goal" value={d.goal} disabled={!d.active} onChange={(e) => set(p, { goal: e.target.value })} aria-label={`${p.name} folio goal`} /></td>
            <td><label className="pg-on"><input type="checkbox" checked={d.active} onChange={(e) => set(p, { active: e.target.checked })} /> {d.active ? 'Yes' : `Off the live boards from ${mdy(p.inactive_from || today)}`}</label></td></tr>) })}</tbody></table></div>
      <div className="pg-save"><button type="button" className="btn-primary" disabled={busy || (!Object.keys(edits).length && !dates)} onClick={save}>Save goals</button>{msg && <span role="status">{msg}</span>}</div>
      <p className="sub">Taking someone out of production hides them from the live boards. Their past sales, reports, commissions and login don’t change.</p>
    </Panel>
  )
}
