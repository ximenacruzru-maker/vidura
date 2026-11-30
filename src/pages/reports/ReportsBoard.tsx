// Reports › Board: the Team Space layout (one arcade board, made for the big screen) carrying every data point of the
// Reports dashboard, the Executive Dashboard and the Executive Scorecard — the period's production with its goal and
// pace, written by week against the prior period, premium by carrier and by producer, the book's health (retention,
// premium at risk, policies per client, net growth, renewals ahead) with the renewal chart, both attention lists, the
// scorecard's AgencyZoom metrics, written by folio and the register of every report. Period, book and line filter the
// written business (the AgencyZoom sales ledger), as on the dashboard; a tile or attention item opens the same
// metric-to-action drawer, and a report in the register opens it under Details.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { Json, PerfData } from '../../lib/perf/data'
import { saveGoals, wbFolioKeys } from '../../lib/perf/data'
import { computeExecutive, execProduction, execRows, money0 } from '../../lib/perf/executive'
import { computeReportsDash, metricValue, wbFolioLabel, type Go } from '../../lib/perf/reports'
import { cusRange } from '../../lib/perf/sales'
import { todayPacific } from '../../lib/format'
import { useTvMode } from '../../lib/tvMode'
import { HBars, SERIES } from '../../components/BoardCharts'
import { Donut, RenewalChart, RunningChart } from '../executive/parts'
import { DashDrawer, type DashDrawerState, type DashState } from './ReportsDash'
import ReportsPdfButton from './ReportsPdf'

const windows = (D: PerfData) => (D.EXEC_PROD_WINDOWS.some((w) => w[0] === 'custom') ? D.EXEC_PROD_WINDOWS : [...D.EXEC_PROD_WINDOWS, ['custom', 'Custom range'] as [string, string]])
const bar = (v: number, of: number) => <span className="ts-bar"><i style={{ width: Math.max(0, Math.min(100, of ? (v / of) * 100 : 0)) + '%' }} /></span>
const pctBar = (p: number | null | undefined) => (p == null ? null : <span className="ts-bar"><i style={{ width: Math.max(0, Math.min(100, p)) + '%' }} /></span>)

export function ReportsBoard({ D, st, set, onGo, onDetails, look, extra }: {
  D: PerfData; st: DashState; set: (p: Partial<DashState>) => void; onGo: (g: Go) => void; onDetails: () => void; look: { style: CSSProperties; dark: boolean }; extra?: ReactNode
}) {
  const [tv, setTv] = useTvMode()
  const [drawer, setDrawer] = useState<DashDrawerState>(null)
  const [goals, setGoals] = useState(D.GOALS)
  const [editGoals, setEditGoals] = useState(false)
  const [renewMode, setRenewMode] = useState<'count' | 'prem'>('count')
  const custom = { from: st.from, to: st.to }
  const [cFrom, cTo] = cusRange(st.from, st.to)
  // the Reports dashboard: production for the period, book and line, against the prior period
  const x = computeReportsDash(D, st.win, st.book, st.line, custom)
  const n = x.a.cur
  // the Executive Dashboard: commission and the AgencyZoom official figure for the window; the book's health over the current folio
  const P = execProduction(D, st.win, custom)
  const rows = useMemo(() => execRows(D), [D])
  const ex = useMemo(() => computeExecutive(D, rows, { period: 'folio', book: 'all', line: 'all', customStart: '', customEnd: '', prod: 'folio' }), [D, rows])
  // the Executive Scorecard: the AgencyZoom pull for the current folio
  const R: Json = D.AZ_REPORTS[D.REPORT_DEFAULT_FOLIO] || {}
  const metrics = (D.METRIC_ORDER || []).map((k) => (R.metrics || {})[k]).filter(Boolean) as Json[]

  const gPrem = goals.premium, gPol = goals.policies
  const goalSet = async (k: 'premium' | 'policies', v: string) => {
    const num = Number(String(v).replace(/[^0-9.]/g, ''))
    const next = { ...goals, [k]: num > 0 ? num : null }
    D.GOALS = next
    setGoals(next)
    try { await saveGoals(next) } catch (e: any) { alert('Goal not saved: ' + (e?.message || e)) }
  }

  // carriers and producers for the period (filtered by book and line)
  const carr: Record<string, number> = {}
  n.sales.forEach((s: Json) => { const c = s.carrier || s.source || 'Other'; carr[c] = (carr[c] || 0) + (s.premium || 0) })
  let byC = Object.entries(carr).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))
  if (byC.length > 6) { const tail = byC.slice(5); byC = byC.slice(0, 5).concat([{ label: 'Other (' + tail.length + ')', value: tail.reduce((a, s) => a + s.value, 0) }]) }
  const farmShare = x.kpis[3] ? String(x.kpis[3].value) : ''
  const mixTop = Math.max(1, ...x.mix.map((r) => r.value || 0)), mixTotal = x.mix.reduce((t, r) => t + (r.value || 0), 0) || 1
  // the running total: one folio shows its goal and pace to the folio's last day
  const oneFolio = P.folios.length === 1 ? (D.WB_DATA.folio[P.folios[0]] as { start: string; end: string } | undefined) : undefined
  const points = n.sales.slice().sort((a: Json, b: Json) => (a.date < b.date ? -1 : 1)).reduce((m: { date: string; value: number }[], s: Json) => {
    const l = m[m.length - 1]; if (l && l.date === s.date) l.value += s.premium || 0; else m.push({ date: s.date, value: s.premium || 0 }); return m
  }, [])
  const weekMax = Math.max(1, ...x.chart.series.map((s) => Math.max(s.value || 0, s.value2 || 0)))
  const net = ex.newBizPrem - ex.atRisk
  const ks = wbFolioKeys(D)
  const tone = (t: string) => (t === 'down' || t === 'risk' || t === 'bad' ? ' warn' : t === 'good' ? ' good' : '')

  return <>
    <div className="ts ts-arc rb">
      <div className="ts-head">
        <div>
          <p className="ts-arc-kick">▶ Reports · Executive board</p>
          <p className="ts-title">Reports</p>
          <p className="ts-date">{x.a.r.label}{R.generatedAt ? ` · scorecard pulled ${R.generatedAt}` : ''}</p>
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
          <ReportsPdfButton D={D} />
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

      {/* production for the period: the dashboard's five headline numbers, plus commission */}
      <p className="ts-h rb-sec">💵 Production <span>{x.a.r.label}{st.book !== 'all' ? ` · ${(D.REP_BOOKS.find((b) => b[0] === st.book) || [])[1] || st.book}` : ''}{st.line !== 'all' ? ` · ${st.line}` : ''}</span></p>
      <div className="ts-kpis rb-kpis">
        {x.kpis.map((k, i) => (
          <button key={k.label} type="button" className={'ts-k rb-k' + (i === 0 ? ' hero' : '') + tone(k.tone)} onClick={() => setDrawer({ kind: 'kpi', i })}>
            <span>{k.label}</span><b>{k.value}</b>
            <em>{k.goal}{k.delta ? <><br />{k.tone === 'up' ? '▲ ' : k.tone === 'down' ? '▼ ' : ''}{k.delta}</> : null}</em>
            {i === 0 && gPrem && oneFolio ? bar(n.prem, gPrem) : k.viz?.type === 'ring' || k.viz?.type === 'bar' ? pctBar(k.viz.pct) : null}
          </button>
        ))}
        <div className="ts-k rb-k">
          <span>Producer commission</span><b>{P.folios.length ? money0(P.comm) : '—'}</b>
          <em>{P.folios.length ? `${P.prem ? ((P.comm / P.prem) * 100).toFixed(1) + '% of premium · ' : ''}closed-folio basis` : 'folio windows only'}{P.official ? <><br />AgencyZoom official {money0(P.official)}</> : null}</em>
        </div>
      </div>

      <div className="rb-top">
        <div className="xd ts-run rb-chart" style={look.style}>
          <RunningChart title="Running total vs goal" today={todayPacific()} start={x.a.r.start} end={oneFolio?.end && oneFolio.end > x.a.r.end ? oneFolio.end : x.a.r.end}
            goal={oneFolio ? gPrem || null : null} points={points} clean
            noGoal={oneFolio ? undefined : 'The premium goal is a folio goal: pick a single folio to see it and the pace.'} />
        </div>
        <div className="ts-feed">
          <p className="ts-h">📈 {x.chart.title} <span>{x.chart.sub}</span></p>
          {x.chart.series.length ? (
            <div className="rb-weeks" role="img" aria-label={x.chart.title}>
              {x.chart.series.map((s) => (
                <div key={s.label} className="rb-wk" title={`${s.label}: ${s.text} · prior ${s.text2}`}>
                  <div className="rb-wk-bars"><i style={{ height: Math.max(2, ((s.value || 0) / weekMax) * 100) + '%' }} /><i className="prev" style={{ height: Math.max(2, ((s.value2 || 0) / weekMax) * 100) + '%' }} /></div>
                  <small>{s.label}</small>
                </div>
              ))}
            </div>
          ) : <p className="ts-none">Nothing written in this period.</p>}
          <p className="rb-key"><i /> This period <i className="prev" /> Prior period</p>
        </div>
        <div className="ts-feed">
          <p className="ts-h">🏢 Premium by carrier <span>{farmShare} Farmers</span></p>
          <div className="xd rb-donut" style={look.style}>{byC.length ? <Donut rows={byC} center={farmShare} centerSub="Farmers" /> : <p className="ts-none">No written business in this period.</p>}</div>
        </div>
        <div className="ts-feed">
          <p className="ts-h">🏆 Premium by producer <span>{money0(mixTotal === 1 && !x.mix.length ? 0 : mixTotal)}</span></p>
          {x.mix.length ? <HBars keys={[{ k: 'p', label: 'Premium', color: SERIES.a }]} fmt={money0} max={mixTop} legend={false}
            rows={x.mix.slice(0, 8).map((r) => ({ label: r.label.split(' ')[0], parts: { p: r.value || 0 }, note: Math.round(((r.value || 0) / mixTotal) * 100) + '%' }))} />
            : <p className="ts-none">No sales in this period.</p>}
        </div>
      </div>

      {/* the book's health: the Executive Dashboard's score cards over the current folio */}
      <p className="ts-h rb-sec">📚 Book of business <span>{ex.scoped.length} policies · {ex.clients.length} clients · {ex.periodLabel}</span></p>
      <div className="ts-kpis rb-kpis">
        <div className="ts-k hero"><span>Book premium</span><b>{money0(ex.total)}</b><em>{ex.priced} of {ex.scoped.length} policies priced</em>{bar(ex.priced, ex.scoped.length)}</div>
        <div className={'ts-k' + (ex.retention >= 95 ? ' good' : ' warn')}><span>Retention rate</span><b>{ex.retention.toFixed(1)}%</b><em>goal 95% · {(ex.retention - 95 >= 0 ? '+' : '') + (ex.retention - 95).toFixed(1)} pts</em>{pctBar(ex.retention)}</div>
        <div className={'ts-k' + (ex.terminated.length ? ' warn' : ' good')}><span>Premium at risk</span><b>{money0(ex.atRisk)}</b><em>{ex.terminated.length} polic{ex.terminated.length === 1 ? 'y' : 'ies'} · {ex.total ? ((ex.atRisk / ex.total) * 100).toFixed(0) : 0}% of book</em></div>
        <div className={'ts-k' + (ex.ppc >= 2 ? ' good' : '')}><span>Policies per client</span><b>{ex.ppc.toFixed(2)}</b><em>goal 2.00 · {ex.mono.length} single-line clients</em>{pctBar((ex.ppc / 2) * 100)}</div>
        <div className={'ts-k' + (net >= 0 ? ' good' : ' warn')}><span>Net growth</span><b>{(net >= 0 ? '+' : '−') + money0(Math.abs(net))}</b><em>{money0(ex.newBizPrem)} in · {money0(ex.atRisk)} lost</em></div>
        <div className="ts-k"><span>Renewing this folio</span><b>{money0(ex.winPrem)}</b><em>{ex.renewing.length} polic{ex.renewing.length === 1 ? 'y' : 'ies'} · {ex.total ? ((ex.winPrem / ex.total) * 100).toFixed(1) : 0}% of book</em></div>
      </div>

      <div className="rb-mid">
        <div className="ts-feed">
          <p className="ts-h">🔁 Renewal performance <span>by book · {ex.periodLabel}</span>
            <span className="ts-days rb-seg"><button type="button" className={renewMode === 'count' ? 'on' : ''} onClick={() => setRenewMode('count')}>Policies</button><button type="button" className={renewMode === 'prem' ? 'on' : ''} onClick={() => setRenewMode('prem')}>Premium</button></span></p>
          <div className="xd rb-renew" style={look.style}>{ex.renewing.length ? <RenewalChart months={ex.months} mode={renewMode} colors={D.CHART} bookName={D.BOOK_NAME} /> : <p className="ts-none">No renewals fall in this folio.</p>}</div>
        </div>
        <div className="ts-feed rb-attn">
          <p className="ts-h">🚨 Attention <span>what needs action or watching</span></p>
          <ul>
            {x.attention.map((a, i) => (
              <li key={'d' + i}><button type="button" onClick={() => setDrawer({ kind: 'attn', i })}>
                <span className={'rb-dot ' + (a.tone || '')} aria-hidden="true" /><span><b>{a.title}</b><small>{a.sub}</small></span><em>{a.action || 'Review'} ›</em></button></li>
            ))}
            {ex.attention.map((a) => (
              <li key={'e' + a.t}><div><span className={'rb-dot ' + (a.tone === 'bad' ? 'risk' : a.tone)} aria-hidden="true" /><span><b>{a.t}</b><small>{a.s}</small></span><em>{a.tag}</em></div></li>
            ))}
          </ul>
        </div>
      </div>

      {/* the Executive Scorecard: AgencyZoom's numbers for the folio */}
      <p className="ts-h rb-sec">🧾 Executive scorecard <span>{R.period || 'No AgencyZoom pull yet'}{R.generatedAt ? ` · pulled ${R.generatedAt}` : ''}</span></p>
      {metrics.length ? (
        <div className="rb-score">
          {metrics.map((m) => {
            const pct = m.noData ? null : m.pct != null ? m.pct : m.goal ? Math.min(100, (m.value / m.goal) * 100) : null
            return (
              <button key={m.label} type="button" className={'ts-k rb-sk' + (m.noData ? ' nd' : pct != null && pct >= 100 ? ' good' : '')} onClick={() => onGo({ tab: 'scorecard' })}>
                <span>{m.label}</span><b>{m.noData ? '—' : metricValue(m)}</b>
                <em>{m.noData ? m.why || 'No data' : m.goal != null ? 'Goal ' + (m.money ? money0(m.goal) : m.goal) : m.sub || ''}</em>
                {pctBar(pct)}
              </button>
            )
          })}
        </div>
      ) : <p className="ts-none">The scorecard fills itself from the AgencyZoom pull.</p>}

      <div className="rb-low">
        <div className="ts-feed">
          <p className="ts-h">🗓️ Written by folio <span>AgencyZoom monthly sales summary</span></p>
          {(R.byMonth || []).length ? (
            <ul className="rb-folios">{(R.byMonth as Json[]).slice(0, 12).map((m) => (
              <li key={m.key} className={m.key === D.REPORT_DEFAULT_FOLIO ? 'on' : ''}><span>{m.label} {String(m.year || '')}</span>{bar(m.premium || 0, Math.max(1, ...(R.byMonth as Json[]).map((y) => y.premium || 0)))}<em>{money0(m.premium || 0)} · {m.policies || 0}</em></li>
            ))}</ul>
          ) : <p className="ts-none">Not in this pull.</p>}
        </div>
        <div className="ts-feed">
          <p className="ts-h">📂 Report register <span>open any report</span></p>
          <ul className="rb-reg">{x.register.map((r) => (
            <li key={r[0]}><button type="button" onClick={() => onGo({ tab: r[4] })}><b>{r[0]}</b><small>{r[1]} · {r[2]}</small><em>{r[3] || '—'}</em></button></li>
          ))}</ul>
          <p className="rb-foot">Folios on file: {ks.slice(0, 3).map((k) => wbFolioLabel(D, k)).join(' · ')}</p>
        </div>
      </div>
    </div>
    <div className="xd" style={look.style} data-mode={look.dark ? 'dark' : 'light'}>
      {extra && <div className="wrap rb-extra">{extra}</div>}
      <DashDrawer D={D} drawer={drawer} kpis={x.kpis} attention={x.attention} onClose={() => setDrawer(null)} onGo={(g) => { setDrawer(null); onGo(g) }} />
    </div>
  </>
}
