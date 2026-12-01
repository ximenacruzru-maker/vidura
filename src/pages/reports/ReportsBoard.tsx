// Reports › Board: the Team Space layout (one arcade board, made for the big screen) showing the Reports dashboard, the
// Executive Dashboard and the Executive Scorecard as graphs — the Executive Dashboard carries the exact numbers. The
// running total against the goal, written by week against the prior period and by day, premium by carrier, producer and
// line, gauges for the goals and the book's health (retention, policies per client, priced, at risk) and the
// scorecard's goals, the renewal chart and written by folio. Period, book and line filter the written business (the
// AgencyZoom sales ledger); each report opens under Details from the row at the bottom.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { Json, PerfData } from '../../lib/perf/data'
import { saveGoals } from '../../lib/perf/data'
import { computeExecutive, execProduction, execRows, money0 } from '../../lib/perf/executive'
import { computeReportsDash, type Go } from '../../lib/perf/reports'
import { cusRange } from '../../lib/perf/sales'
import { todayPacific } from '../../lib/format'
import { useTvMode } from '../../lib/tvMode'
import { HBars, SERIES } from '../../components/BoardCharts'
import { Donut, RenewalChart, RunningChart } from '../executive/parts'
import type { DashState } from './ReportsDash'
import { Link } from 'react-router-dom'

const windows = (D: PerfData) => (D.EXEC_PROD_WINDOWS.some((w) => w[0] === 'custom') ? D.EXEC_PROD_WINDOWS : [...D.EXEC_PROD_WINDOWS, ['custom', 'Custom range'] as [string, string]])
const k$ = (n: number) => (Math.abs(n) >= 1000 ? '$' + (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : '$' + Math.round(n))

/** the huge neon number at the top of a graph, with what it is under it */
const Big = ({ v, s, tone }: { v: ReactNode; s?: ReactNode; tone?: 'good' | 'warn' | 'bad' | 'cyan' }) => <p className={'rb-big' + (tone ? ' ' + tone : '')}><b>{v}</b>{s && <small>{s}</small>}</p>

/** a ring gauge: how far along something is (capped at 100%), with what it measures under it */
function Ring({ pct, label, sub, tone }: { pct: number | null; label: string; sub?: string; tone?: 'good' | 'warn' | 'bad' }) {
  const p = pct == null ? 0 : Math.max(0, Math.min(100, pct)), R = 26, C = 2 * Math.PI * R
  const col = tone === 'bad' ? '#ff5c7a' : tone === 'warn' ? '#ffb547' : tone === 'good' ? '#39ff88' : '#00e5ff'
  return (
    <div className="rb-ring" title={sub ? `${label}: ${sub}` : label}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r={R} fill="none" stroke="#1e2357" strokeWidth="7" />
        <circle cx="32" cy="32" r={R} fill="none" stroke={col} strokeWidth="7" strokeDasharray={`${((C * p) / 100).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90 32 32)" style={{ filter: `drop-shadow(0 0 3px ${col})` }} />
        <text x="32" y="36" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff">{pct == null ? '—' : Math.round(pct) + '%'}</text>
      </svg>
      <b>{label}</b>{sub && <small>{sub}</small>}
    </div>
  )
}

/** columns: one bar per item (and a second, dimmer one for a comparison), the label under each */
function Columns({ items, money = true }: { items: { label: string; value: number; value2?: number; title?: string }[]; money?: boolean }) {
  const max = Math.max(1, ...items.map((i) => Math.max(i.value || 0, i.value2 || 0)))
  return (
    <div className="rb-weeks" role="img" aria-label={items.map((i) => `${i.label} ${money ? money0(i.value) : i.value}`).join(', ')}>
      {items.map((s, n) => (
        <div key={s.label + n} className="rb-wk" title={s.title || `${s.label}: ${money ? money0(s.value) : s.value}`}>
          <div className="rb-wk-bars"><i style={{ height: Math.max(2, ((s.value || 0) / max) * 100) + '%' }} />{s.value2 != null && <i className="prev" style={{ height: Math.max(2, ((s.value2 || 0) / max) * 100) + '%' }} />}</div>
          <small>{s.label}</small>
        </div>
      ))}
    </div>
  )
}

export function ReportsBoard({ D, st, set, onGo, onDetails, look, extra }: {
  D: PerfData; st: DashState; set: (p: Partial<DashState>) => void; onGo: (g: Go) => void; onDetails: () => void; look: { style: CSSProperties; dark: boolean }; extra?: ReactNode
}) {
  const [tv, setTv] = useTvMode()
  const [goals, setGoals] = useState(D.GOALS)
  const [editGoals, setEditGoals] = useState(false)
  const [renewMode, setRenewMode] = useState<'count' | 'prem'>('prem')
  const custom = { from: st.from, to: st.to }
  const [cFrom, cTo] = cusRange(st.from, st.to)
  // the Reports dashboard: production for the period, book and line, against the prior period
  const x = computeReportsDash(D, st.win, st.book, st.line, custom)
  const n = x.a.cur
  // the Executive Dashboard: the window's folios; the book's health over the current folio
  const P = execProduction(D, st.win, custom)
  const rows = useMemo(() => execRows(D), [D])
  const ex = useMemo(() => computeExecutive(D, rows, { period: 'folio', book: 'all', line: 'all', customStart: '', customEnd: '', prod: 'folio' }), [D, rows])
  // the Executive Scorecard: the AgencyZoom pull for the current folio
  const R: Json = D.AZ_REPORTS[D.REPORT_DEFAULT_FOLIO] || {}
  const scored = ((D.METRIC_ORDER || []).map((k) => (R.metrics || {})[k]).filter(Boolean) as Json[])
    .filter((m) => !m.noData && (m.pct != null || m.goal))

  const gPrem = goals.premium, gPol = goals.policies
  const goalSet = async (k: 'premium' | 'policies', v: string) => {
    const num = Number(String(v).replace(/[^0-9.]/g, ''))
    const next = { ...goals, [k]: num > 0 ? num : null }
    D.GOALS = next
    setGoals(next)
    try { await saveGoals(next) } catch (e: any) { alert('Goal not saved: ' + (e?.message || e)) }
  }

  // carriers, producers and lines for the period (filtered by book and line)
  const carr: Record<string, number> = {}, lines: Record<string, number> = {}
  n.sales.forEach((s: Json) => {
    const c = s.carrier || s.source || 'Other'; carr[c] = (carr[c] || 0) + (s.premium || 0)
    const l = s.policyType || 'Other'; lines[l] = (lines[l] || 0) + (s.premium || 0)
  })
  let byC = Object.entries(carr).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))
  if (byC.length > 6) { const tail = byC.slice(5); byC = byC.slice(0, 5).concat([{ label: 'Other (' + tail.length + ')', value: tail.reduce((a, s) => a + s.value, 0) }]) }
  const byL = Object.entries(lines).sort((a, b) => b[1] - a[1]).slice(0, 8)
  const farm = n.sales.filter((s: Json) => /farmers|foremost|bristol|toggle|kraft/i.test(s.carrier || s.source || '')).reduce((t: number, s: Json) => t + (s.premium || 0), 0)
  const share = n.prem ? (farm / n.prem) * 100 : 0
  const mixTop = Math.max(1, ...x.mix.map((r) => r.value || 0)), mixTotal = x.mix.reduce((t, r) => t + (r.value || 0), 0) || 1
  // the running total: one folio shows its goal and pace to the folio's last day
  const oneFolio = P.folios.length === 1 ? (D.WB_DATA.folio[P.folios[0]] as { start: string; end: string } | undefined) : undefined
  const points = n.sales.slice().sort((a: Json, b: Json) => (a.date < b.date ? -1 : 1)).reduce((m: { date: string; value: number }[], s: Json) => {
    const l = m[m.length - 1]; if (l && l.date === s.date) l.value += s.premium || 0; else m.push({ date: s.date, value: s.premium || 0 }); return m
  }, [])
  const days = Object.keys(n.byDay || {}).sort().slice(-31).map((d) => ({ label: d.slice(8), value: n.byDay[d] || 0, title: `${d}: ${money0(n.byDay[d] || 0)}` }))
  const conv = n.quotes && n.quotes >= n.sales.length ? (n.sales.length / n.quotes) * 100 : null
  const folios = ((R.byMonth || []) as Json[]).slice(0, 12).reverse()
  const vsPrior = x.a.prev.prem ? ((n.prem - x.a.prev.prem) / x.a.prev.prem) * 100 : null
  const best = days.reduce<(typeof days)[number] | null>((b, d) => (!b || d.value > b.value ? d : b), null)

  return <>
    <div className="ts ts-arc rb">
      <div className="ts-head">
        <div>
          <p className="ts-arc-kick">▶ Reports · Executive board</p>
          <p className="ts-title">Reports</p>
          <p className="ts-date">{x.a.r.label} · the exact numbers are on the Executive Dashboard</p>
        </div>
        <div className="ts-head-r">
          <div className="ts-days rb-f" role="group" aria-label="Filters">
            <select value={st.win} onChange={(e) => set({ win: e.target.value })} aria-label="Period">{windows(D).map((w) => <option key={w[0]} value={w[0]}>{w[1]}</option>)}</select>
            {st.win === 'custom' && <>
              <input type="date" value={cFrom} max={cTo} onChange={(e) => set({ from: e.target.value })} aria-label="From" />
              <input type="date" value={cTo} min={cFrom} onChange={(e) => set({ to: e.target.value })} aria-label="To" />
            </>}
            <select value={st.book} onChange={(e) => set({ book: e.target.value })} aria-label="Book">{(D.REP_BOOKS || []).map((b) => <option key={b[0]} value={b[0]}>{b[1]}</option>)}</select>
            <select value={st.line} onChange={(e) => set({ line: e.target.value })} aria-label="Line"><option value="all">All lines</option>{x.lines.map((l) => <option key={l} value={l}>{l}</option>)}</select>
            <button type="button" className={editGoals ? 'on' : ''} onClick={() => setEditGoals(!editGoals)}>🎯 Goals</button>
          </div>
          <Link to="/sdr" className="rp-pdf-btn rb-sdr">📞 SDR Transfers</Link>
          <div className="ts-days" role="group" aria-label="View">
            <button type="button" className="on" aria-pressed="true">Board</button>
            <button type="button" onClick={onDetails}>Details</button>
          </div>
          <button type="button" className="ts-tv" onClick={() => setTv(!tv)}>{tv ? '✕ Exit TV mode' : '📺 TV mode'}</button>
        </div>
      </div>
      {editGoals && (
        <div className="ts-feed rb-goals">
          <label>Premium goal (folio)<input defaultValue={gPrem || ''} placeholder="Not set" inputMode="numeric" onBlur={(e) => e.target.value !== String(gPrem || '') && goalSet('premium', e.target.value)} /></label>
          <label>Policy goal (folio)<input defaultValue={gPol || ''} placeholder="Not set" inputMode="numeric" onBlur={(e) => e.target.value !== String(gPol || '') && goalSet('policies', e.target.value)} /></label>
          <span>Saved for the whole agency · the Executive Dashboard and Team Space use the same goals</span>
        </div>
      )}

      {/* production: the trend */}
      <div className="rb-top">
        <div className="ts-feed rb-runf">
          <p className="ts-h">🏁 Running total vs goal <span>{oneFolio ? 'with the pace to the folio’s end' : x.a.r.label}</span></p>
          <Big v={money0(n.prem)} s={gPrem && oneFolio ? `${Math.round((n.prem / gPrem) * 100)}% of the ${money0(gPrem)} goal` : `${n.sales.length} policies written`} />
          <div className="xd ts-run rb-chart" style={look.style}><RunningChart title="" today={todayPacific()} start={x.a.r.start} end={oneFolio?.end && oneFolio.end > x.a.r.end ? oneFolio.end : x.a.r.end}
            goal={oneFolio ? gPrem || null : null} points={points} clean
            noGoal={oneFolio ? undefined : 'The premium goal is a folio goal: pick a single folio to see it and the pace.'} /></div>
        </div>
        <div className="ts-feed">
          <p className="ts-h">📈 {x.chart.title} <span>vs prior period</span></p>
          <Big v={vsPrior == null ? money0(n.prem) : (vsPrior >= 0 ? '+' : '') + vsPrior.toFixed(0) + '%'} s={vsPrior == null ? 'no prior period to compare' : `vs ${money0(x.a.prev.prem)} the period before`} tone={vsPrior == null ? undefined : vsPrior >= 0 ? 'good' : 'bad'} />
          {x.chart.series.length ? <Columns items={x.chart.series.map((s) => ({ label: s.label, value: s.value || 0, value2: s.value2 || 0, title: `${s.label}: ${s.text} · prior ${s.text2}` }))} />
            : <p className="ts-none">Nothing written in this period.</p>}
          <p className="rb-key"><i /> This period <i className="prev" /> Prior period</p>
        </div>
        <div className="ts-feed">
          <p className="ts-h">📅 Written by day <span>{x.a.r.label}</span></p>
          <Big v={best ? money0(best.value) : '$0'} s={best ? `best day · ${best.title.slice(5, 10).replace('-', '/')} · ${days.length} selling days` : 'no sales yet'} tone="cyan" />
          {days.length ? <Columns items={days} /> : <p className="ts-none">No sales on the ledger in this period.</p>}
        </div>
      </div>

      {/* production: where it came from */}
      <div className="rb-top rb-top3">
        <div className="ts-feed">
          <p className="ts-h">🏢 Premium by carrier <span>{byC.length} carriers</span></p>
          <Big v={Math.round(share) + '%'} s={`Farmers & Foremost · ${money0(farm)}`} tone={share >= 70 ? 'good' : 'warn'} />
          <div className="xd rb-donut" style={look.style}>{byC.length ? <Donut rows={byC} center={Math.round(share) + '%'} centerSub="Farmers" /> : <p className="ts-none">No written business in this period.</p>}</div>
        </div>
        <div className="ts-feed">
          <p className="ts-h">🏆 Premium by producer <span>share of written premium</span></p>
          <Big v={x.mix[0] ? k$(x.mix[0].value || 0) : '$0'} s={x.mix[0] ? `${x.mix[0].label.split(' ')[0]} leads · ${Math.round(((x.mix[0].value || 0) / mixTotal) * 100)}% of the total` : 'no sales yet'} />
          {x.mix.length ? <HBars keys={[{ k: 'p', label: 'Premium', color: SERIES.a }]} fmt={k$} max={mixTop} legend={false}
            rows={x.mix.slice(0, 8).map((r) => ({ label: r.label.split(' ')[0], parts: { p: r.value || 0 }, note: Math.round(((r.value || 0) / mixTotal) * 100) + '%' }))} />
            : <p className="ts-none">No sales in this period.</p>}
        </div>
        <div className="ts-feed">
          <p className="ts-h">🧩 Premium by line <span>what was written</span></p>
          <Big v={byL[0] ? k$(byL[0][1]) : '$0'} s={byL[0] ? `${byL[0][0]} on top · ${byL.length} lines` : 'no sales yet'} tone="cyan" />
          {byL.length ? <HBars keys={[{ k: 'p', label: 'Premium', color: SERIES.b }]} fmt={k$} max={Math.max(1, ...byL.map((l) => l[1]))} legend={false}
            rows={byL.map(([label, v]) => ({ label, parts: { p: v }, note: Math.round((v / (n.prem || 1)) * 100) + '%' }))} />
            : <p className="ts-none">No sales in this period.</p>}
        </div>
      </div>

      {/* gauges: the goals, the book's health and the scorecard */}
      <div className="ts-feed">
        <p className="ts-h">🎯 Goals &amp; book health <span>{ex.periodLabel}</span></p>
        <div className="rb-rings">
          <Ring label="Premium goal" pct={gPrem && oneFolio ? (n.prem / gPrem) * 100 : null} sub={gPrem ? (oneFolio ? 'of the folio goal' : 'pick one folio') : 'no goal set'} tone={gPrem && n.prem >= gPrem ? 'good' : undefined} />
          <Ring label="Policy goal" pct={gPol && oneFolio ? (n.sales.length / gPol) * 100 : null} sub={gPol ? (oneFolio ? 'of the folio goal' : 'pick one folio') : 'no goal set'} tone={gPol && n.sales.length >= gPol ? 'good' : undefined} />
          <Ring label="Quote → sale" pct={conv} sub="close rate" tone={conv != null && conv >= 30 ? 'good' : 'warn'} />
          <Ring label="Farmers share" pct={share} sub="goal 70%+" tone={share >= 70 ? 'good' : 'warn'} />
          <Ring label="Retention" pct={ex.retention} sub="goal 95%" tone={ex.retention >= 95 ? 'good' : 'warn'} />
          <Ring label="Policies / client" pct={(ex.ppc / 2) * 100} sub="toward 2.00" tone={ex.ppc >= 2 ? 'good' : 'warn'} />
          <Ring label="Policies priced" pct={ex.scoped.length ? (ex.priced / ex.scoped.length) * 100 : null} sub="carry a premium" tone="good" />
          <Ring label="Premium at risk" pct={ex.total ? (ex.atRisk / ex.total) * 100 : 0} sub="of the book (lower is better)" tone={ex.terminated.length ? 'bad' : 'good'} />
          {scored.map((m) => <Ring key={m.label} label={m.label} pct={m.pct != null ? m.pct : (m.value / m.goal) * 100} sub="scorecard goal" tone={(m.pct != null ? m.pct : (m.value / m.goal) * 100) >= 100 ? 'good' : undefined} />)}
        </div>
      </div>

      <div className="rb-mid">
        <div className="ts-feed">
          <p className="ts-h">🔁 Renewals by month <span>by book · {ex.periodLabel}</span>
            <span className="ts-days rb-seg"><button type="button" className={renewMode === 'prem' ? 'on' : ''} onClick={() => setRenewMode('prem')}>Premium</button><button type="button" className={renewMode === 'count' ? 'on' : ''} onClick={() => setRenewMode('count')}>Policies</button></span></p>
          <Big v={money0(ex.winPrem)} s={`${ex.renewing.length} policies renewing · retention ${ex.retention.toFixed(1)}%`} tone={ex.retention >= 95 ? 'good' : 'warn'} />
          <div className="xd rb-renew" style={look.style}>{ex.renewing.length ? <RenewalChart months={ex.months} mode={renewMode} colors={D.CHART} bookName={D.BOOK_NAME} /> : <p className="ts-none">No renewals fall in this folio.</p>}</div>
        </div>
        <div className="ts-feed">
          <p className="ts-h">🗓️ Written by folio <span>AgencyZoom monthly sales summary</span></p>
          <Big v={folios.length ? k$(Math.max(...folios.map((m) => m.premium || 0))) : '—'} s={folios.length ? `best folio · ${(folios.reduce((b, m) => ((m.premium || 0) > (b.premium || 0) ? m : b), folios[0]) || {}).label || ''}` : 'not in this pull'} />
          {folios.length ? <Columns items={folios.map((m) => ({ label: String(m.label || '').slice(0, 3), value: m.premium || 0, title: `${m.label} ${m.year || ''}: ${money0(m.premium || 0)} · ${m.policies || 0} policies` }))} />
            : <p className="ts-none">Not in this pull.</p>}
        </div>
      </div>

      <div className="rb-open">
        <span>Open a report</span>
        {x.register.map((r) => <button key={r[0]} type="button" onClick={() => onGo({ tab: r[4] })}>{r[0]}</button>)}
      </div>
    </div>
    {extra && <div className="xd" style={look.style} data-mode={look.dark ? 'dark' : 'light'}><div className="wrap rb-extra">{extra}</div></div>}
  </>
}
