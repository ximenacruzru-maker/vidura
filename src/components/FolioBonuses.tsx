// Shannon's Space: the weekly bonus, week by week (Monday to Sunday) through a folio, worked out from the week's sales,
// with the reason for every result. A week earns the bonus either way:
//  - A: $7,500+ total sold that week, and 2 life apps or 1 life policy issued and paid;
//  - B: $5,000+ premium at a 60%+ Farmers mix, and 2 life apps (issued and paid or not).
// Issued-and-paid life policies come from AgencyZoom (it only has issued policies); life apps that aren't issued yet are
// entered here by the owner or an admin for each person and week (bonus_life_apps), and an issued policy counts as an
// app too. The Money-Making Monday flyer sits on the board as the bonus announcement, and each result copies as text.
import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/useAsync'
import { useAuth } from '../auth'
import { isAdmin } from '../lib/data'
import { useFolio } from './FolioPicker'
import { revenueLine } from '../lib/perf/farmersRevenue'
import { addDays, mdy, money0, todayPacific } from '../lib/format'
import flyer from '../assets/bonus/money-making-monday.webp'

const FAMILY = /farmers|foremost/i
const RULE = { a: 7500, b: 5000, mix: 60, apps: 2 }
interface Sale { producer: string | null; line: string | null; carrier: string | null; premium: number | string | null; sale_date: string }
interface Row { name: string; n: number; written: number; farmers: number; mix: number; issued: number; pending: number; apps: number }
interface Week { from: string; to: string }

/** the folio's weeks, Monday to Sunday (Money-Making Monday), cut to the folio's own first and last days */
function weeksOf(start: string, end: string): Week[] {
  const out: Week[] = []
  let d = start
  while (d <= end) {
    const wd = new Date(d + 'T12:00:00Z').getUTCDay(), sun = addDays(d, (7 - wd) % 7)
    const to = sun < end ? sun : end
    out.push({ from: d, to }); d = addDays(to, 1)
  }
  return out
}
const tidy = (s: string | null | undefined) => (s || '').replace(/\s+/g, ' ').trim()

function rowsFor(sales: Sale[], owner: string, pendingOf: (name: string) => number): Row[] {
  const by = new Map<string, Row>()
  for (const s of sales) {
    const name = tidy(s.producer)
    if (!name || name === 'Unassigned' || name.toLowerCase() === owner.toLowerCase()) continue
    const r = by.get(name) || { name, n: 0, written: 0, farmers: 0, mix: 0, issued: 0, pending: 0, apps: 0 }
    const p = Number(s.premium) || 0
    r.n++; r.written += p
    if (FAMILY.test(s.carrier || '')) r.farmers += p
    if (revenueLine(s.line) === 'life') r.issued++
    by.set(name, r)
  }
  return [...by.values()].map((r) => {
    const pending = pendingOf(r.name)
    return { ...r, mix: r.written ? Math.round((r.farmers / r.written) * 100) : 0, pending, apps: r.issued + pending }
  }).sort((a, b) => b.written - a.written)
}
const lifeA = (r: Row) => r.apps >= RULE.apps || r.issued >= 1
const pathA = (r: Row) => r.written >= RULE.a && lifeA(r)
const pathB = (r: Row) => r.farmers >= RULE.b && r.mix >= RULE.mix && r.apps >= RULE.apps
const earned = (r: Row) => pathA(r) || pathB(r)
/** how many more life apps would earn it, when the sales part of a path is already met (null: sales fall short) */
function appsShort(r: Row): number | null {
  const opts: number[] = []
  if (r.written >= RULE.a) opts.push(lifeA(r) ? 0 : RULE.apps - r.apps)
  if (r.farmers >= RULE.b && r.mix >= RULE.mix) opts.push(Math.max(0, RULE.apps - r.apps))
  return opts.length ? Math.max(0, Math.min(...opts)) : null
}
const lifeWord = (n: number) => `${n} life app${n === 1 ? '' : 's'}`

/** a person's week as text, citing the rules: to paste into a message if a result is questioned */
function proof(r: Row, w: Week) {
  const yes = (b: boolean) => (b ? '✓' : '✗')
  return [
    `${r.name}: weekly bonus for the week of ${mdy(w.from)} – ${mdy(w.to)}`,
    `Weekly bonus rules: ($7,500+ sold in the week and 2 life apps or 1 life policy issued and paid) or ($5,000+ premium at 60%+ Farmers mix and 2 life apps).`,
    ``,
    `Result: ${earned(r) ? 'BONUS EARNED' : 'not earned'}`,
    ``,
    `Path A: ${pathA(r) ? 'met' : 'not met'}`,
    `${yes(r.written >= RULE.a)} ${money0(r.written)} total sold (needs $7,500+)`,
    `${yes(lifeA(r))} ${lifeWord(r.apps)}, ${r.issued} issued and paid (needs 2 apps or 1 issued and paid)`,
    ``,
    `Path B: ${pathB(r) ? 'met' : 'not met'}`,
    `${yes(r.farmers >= RULE.b && r.mix >= RULE.mix)} ${money0(r.farmers)} Farmers premium at ${r.mix}% Farmers mix (needs $5,000+ at 60%+)`,
    `${yes(r.apps >= RULE.apps)} ${lifeWord(r.apps)} (needs 2, issued and paid or not)`,
    ``,
    `From ${r.n} sold polic${r.n === 1 ? 'y' : 'ies'} in AgencyZoom that week (by sold date). Life: ${r.issued} issued and paid in AgencyZoom${r.pending ? ` + ${r.pending} submitted, not issued yet (recorded in Declara)` : ''}.`,
  ].join('\n')
}
function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false)
  return <button type="button" className="hgx-btn fbx-copy" title="Copy this result, with the reasons and the rules it’s based on" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 2000) } catch { window.prompt('Copy this:', text) } }}>{ok ? '✓ Copied' : '📋 Copy'}</button>
}
const Check = ({ ok, children }: { ok: boolean; children: ReactNode }) => <li className={ok ? 'ok' : 'no'}><i aria-hidden="true">{ok ? '✓' : '✗'}</i><span>{children}</span></li>

/** the owner and admins record a person's life apps submitted that week that aren't issued yet */
function AppsInput({ name, week, value, onSaved }: { name: string; week: string; value: number; onSaved: () => void }) {
  const [v, setV] = useState(String(value)), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  useEffect(() => { setV(String(value)) }, [value])
  const save = async () => {
    const n = Math.max(0, Math.min(50, Math.floor(Number(v) || 0)))
    if (n === value) { setV(String(n)); return }
    setBusy(true); setErr('')
    const { error } = n === 0
      ? await supabase.from('bonus_life_apps').delete().eq('name', name).eq('week_start', week)
      : await supabase.from('bonus_life_apps').upsert({ name, week_start: week, apps: n, updated_at: new Date().toISOString() }, { onConflict: 'agency_id,name,week_start' })
    setBusy(false)
    if (error) setErr('Not saved: ' + error.message); else onSaved()
  }
  return <label className="fbx-apps">Life apps submitted, not issued yet
    <input className="fld" inputMode="numeric" value={v} disabled={busy} onChange={(e) => setV(e.target.value.replace(/[^0-9]/g, ''))} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} aria-label={`${name}: life apps submitted that week, not issued yet`} />
    {err && <small className="hgx-msg">{err}</small>}</label>
}

export default function FolioBonuses({ owner }: { owner: string }) {
  const { me } = useAuth()
  const admin = isAdmin(me?.role)
  const today = todayPacific()
  const { folios } = useFolio()
  const sorted = [...folios].sort((a, b) => b.start_date.localeCompare(a.start_date))
  const lastDone = sorted.find((f) => f.end_date < today && !f.in_progress) || sorted.find((f) => !f.in_progress) || sorted[0]
  const [pick, setPick] = useState('')
  const folio = folios.find((f) => f.start_date === pick) || lastDone
  const [wk, setWk] = useState(0), [tick, setTick] = useState(0)
  useEffect(() => { setWk(0) }, [folio?.start_date])
  const d = useAsync(async () => {
    if (!folio) return { sales: [] as Sale[], apps: [] as { name: string; week_start: string; apps: number }[] }
    const [r, a] = await Promise.all([
      supabase.from('policies_sold').select('producer, line, carrier, premium, sale_date').gte('sale_date', folio.start_date).lte('sale_date', folio.end_date).limit(10000),
      supabase.from('bonus_life_apps').select('name, week_start, apps').gte('week_start', folio.start_date).lte('week_start', folio.end_date),
    ])
    if (r.error) throw r.error
    return { sales: (r.data || []) as Sale[], apps: (a.data || []) as { name: string; week_start: string; apps: number }[] }
  }, [folio?.start_date, folio?.end_date, tick])
  if (!folio) return null
  const weeks = weeksOf(folio.start_date, folio.end_date)
  const i = Math.min(wk, weeks.length - 1), week = weeks[i]
  const sales = d.data?.sales || [], apps = d.data?.apps || []
  const pendingFor = (w: Week) => (n: string) => apps.filter((x) => x.week_start === w.from && tidy(x.name).toLowerCase() === n.toLowerCase()).reduce((t, x) => t + x.apps, 0)
  const grid = weeks.map((w) => rowsFor(sales.filter((x) => x.sale_date >= w.from && x.sale_date <= w.to), owner, pendingFor(w)))
  const names = [...new Set(grid.flat().map((r) => r.name))].sort()
  const rows = grid[i] || []
  const going = week.to >= today
  const won = grid.flatMap((rs, k) => rs.filter(earned).map((r) => `${r.name.split(' ')[0]} (wk ${k + 1})`))
  const close = grid.flatMap((rs, k) => rs.filter((r) => !earned(r) && appsShort(r) != null).map((r) => `${r.name.split(' ')[0]} (wk ${k + 1}: ${appsShort(r)} more)`))
  return (
    <section className="hgx fbx" aria-label="Weekly bonus">
      <div className="hgx-head">
        <div><p className="hgx-kick">MONEY-MAKING MONDAY · WEEKLY BONUS</p><h2 className="hgx-title">💰 WHO EARNED A BONUS</h2></div>
        <div className="hgx-head-r">
          <label className="wb-day"><span>Folio</span>
            <select className="fld" value={folio.start_date} onChange={(e) => setPick(e.target.value)}>
              {sorted.map((f) => <option key={f.start_date} value={f.start_date}>{mdy(f.start_date).slice(0, 5)} – {mdy(f.end_date).slice(0, 5)}{f.in_progress ? ' (in progress)' : ''}</option>)}
            </select></label>
          <div className="hgx-score" title="Weekly bonuses earned in this folio"><span>EARNED</span><b>{won.length}</b></div>
        </div>
      </div>
      <div className="fbx-rules">
        <a href={flyer} target="_blank" rel="noopener noreferrer" title="Open the Money-Making Monday flyer full size"><img src={flyer} alt="The Money-Making Monday bonus flyer" /></a>
        <span><b>📎 The weekly bonus rules</b>
          <small>Each week (Monday to Sunday) earns the bonus either way:</small>
          <small><b>A.</b> $7,500+ total sold that week, and 2 life apps or 1 life policy issued and paid.</small>
          <small><b>B.</b> $5,000+ premium at a 60%+ Farmers mix, and 2 life apps (issued and paid or not).</small>
          <small>Tap the flyer to open the Money-Making Monday announcement.</small></span>
      </div>
      {d.data && <p className="fbx-sum"><b>This folio:</b> {won.length ? <>bonus earned by {won.join(', ')}</> : 'no week has earned the bonus yet'}{close.length ? <> · <b>only life apps short:</b> {close.join(', ')}</> : null}.</p>}
      {d.error ? <p className="hgx-msg">Couldn’t read the folio’s sales.</p> : !d.data ? <p className="hgx-dim">Adding up the folio…</p> : <>
        <div className="tbl-wrap fbx-weeks"><table className="hgx-tbl">
          <thead><tr><th>Who</th>{weeks.map((w, k) => <th key={w.from}><button type="button" className={'fbx-wk' + (k === i ? ' on' : '')} onClick={() => setWk(k)}>Wk {k + 1}<small>{mdy(w.from).slice(0, 5)}–{mdy(w.to).slice(0, 5)}</small></button></th>)}</tr></thead>
          <tbody>{names.length ? names.map((n) => <tr key={n}><td className="strong">{n}</td>{grid.map((rs, k) => {
            const r = rs.find((x) => x.name === n), short = r ? appsShort(r) : null
            return <td key={k} className={'fbx-cell' + (k === i ? ' on' : '')}>{!r ? <span className="fbx-dim">no sales</span> : <>
              {earned(r) ? <b className="fbx-b gold">BONUS ✓</b> : short != null ? <b className="fbx-b teal">needs {lifeWord(short)}</b> : <span className="fbx-dim">—</span>}
              <small>{money0(r.written)} · {r.mix}% Farmers · {r.apps} life</small></>}</td>
          })}</tr>) : <tr><td colSpan={weeks.length + 1} className="fbx-dim">No sales in this folio.</td></tr>}</tbody>
        </table></div>
        <p className="fbx-wkh">Week {i + 1}: {mdy(week.from)} – {mdy(week.to)}{going ? ' (still going)' : ''} <span>(tap a week above to switch)</span></p>
        {!rows.length ? <p className="hgx-dim">No sales this week{going ? ' yet' : ''}.</p> : <div className="fbx-grid">{rows.map((r) => {
          const a = pathA(r), b = pathB(r), ok = a || b, short = appsShort(r)
          const salesShort = r.written < RULE.a && (r.farmers < RULE.b || r.mix < RULE.mix)
          return (
            <div key={r.name} className={'fbx-card' + (ok ? ' won' : '')}>
              <div className="fbx-who"><div><b>{r.name}</b><small>{r.n} polic{r.n === 1 ? 'y' : 'ies'} · {money0(r.written)} sold</small></div><CopyBtn text={proof(r, week)} /></div>
              <p className={'fbx-verdict' + (ok ? ' won' : '')}>{ok ? `🎉 BONUS EARNED (path ${a && b ? 'A and B' : a ? 'A' : 'B'})` : short != null ? `Not yet: ${short} more life app${short === 1 ? '' : 's'} would earn it` : 'Not earned this week'}</p>
              <div className={'fbx-tier' + (a ? ' won' : '')}>
                <p className="fbx-t"><span>Path A · $7,500 sold</span><b>{a ? 'MET ✓' : 'NOT MET'}</b></p>
                <ul>
                  <Check ok={r.written >= RULE.a}>{money0(r.written)} total sold <em>(needs $7,500+)</em></Check>
                  <Check ok={lifeA(r)}>{lifeWord(r.apps)}, {r.issued} issued and paid <em>(needs 2 apps or 1 issued and paid)</em></Check>
                </ul>
              </div>
              <div className={'fbx-tier' + (b ? ' won' : '')}>
                <p className="fbx-t"><span>Path B · $5,000 at 60% Farmers</span><b>{b ? 'MET ✓' : 'NOT MET'}</b></p>
                <ul>
                  <Check ok={r.farmers >= RULE.b && r.mix >= RULE.mix}>{money0(r.farmers)} Farmers premium, {r.mix}% Farmers mix <em>(needs $5,000+ at 60%+)</em></Check>
                  <Check ok={r.apps >= RULE.apps}>{lifeWord(r.apps)} <em>(needs 2, issued and paid or not)</em></Check>
                </ul>
              </div>
              <p className="fbx-why">{ok
                ? `Why: ${[a && `${money0(r.written)} sold with ${r.issued >= 1 ? `${r.issued} life issued and paid` : lifeWord(r.apps)}`, b && `${money0(r.farmers)} Farmers at ${r.mix}% with ${lifeWord(r.apps)}`].filter(Boolean).join('; ')}.`
                : `Why not: ${salesShort ? `sold ${money0(r.written)} (A needs $7,500) and ${money0(r.farmers)} Farmers at ${r.mix}% (B needs $5,000 at 60%)` : `sales are there, but ${lifeWord(r.apps)}${r.issued ? ` (${r.issued} issued)` : ''}: needs ${short} more`}.`}</p>
              <p className="fbx-life">Life: {r.issued} issued and paid in AgencyZoom{r.pending ? ` + ${r.pending} submitted, not issued yet` : ''}.</p>
              {admin && <AppsInput name={r.name} week={week.from} value={r.pending} onSaved={() => setTick((t) => t + 1)} />}
            </div>
          )
        })}</div>}
      </>}
      <p className="hgx-dim fbx-note">Sales are AgencyZoom’s sold policies by sold date. Issued-and-paid life policies come from AgencyZoom; life apps that aren’t issued yet aren’t in AgencyZoom, so Shannon or an admin enters them on each card.</p>
    </section>
  )
}
