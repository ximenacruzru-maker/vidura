// Shannon's Space: the folio bonuses from Money-Making Monday, worked out from the folio's sales, with the reason for
// each one (every requirement and the number that met it or fell short). The Money-Making Monday flyer itself sits on
// the board (tap to open it full size) so a result can be checked against the rules as announced, and each person's
// result copies as text that cites them.
//  - Tier 3+ Elite, $250: $1,500+ agency commission, $7,500+ total written premium, and $5,000+ premium with a 60%+
//    Farmers mix. No life policy required.
//  - Tier 3A Performance, $150: 40+ points, at least one P&C policy and at least one life policy (no life, no $150).
//    Declara doesn't track points, so a 3A that meets the policy requirements reads "if 40+ points" for Shannon to confirm.
// Agency commission is estimated from the Farmers rates (auto 9%, home 12%, business 15%, umbrella 7%, life 50%) on
// Farmers and Foremost policies; brokered commission isn't recorded, so the real number can only be higher.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/useAsync'
import { useFolio } from './FolioPicker'
import { FARMERS_RATES, revenueLine } from '../lib/perf/farmersRevenue'
import { mdy, money0, todayPacific } from '../lib/format'
import flyer from '../assets/bonus/money-making-monday.webp'

const FAMILY = /farmers|foremost/i
const ELITE = { cash: 250, commission: 1500, written: 7500, farmers: 5000, mix: 60 }
const PERF = { cash: 150, points: 40 }
interface Sale { producer: string | null; line: string | null; carrier: string | null; premium: number | string | null }
interface Row { name: string; n: number; written: number; farmers: number; mix: number; commission: number; life: number; pc: number }

function rowsFor(sales: Sale[], owner: string): Row[] {
  const by = new Map<string, Row>()
  for (const s of sales) {
    const name = (s.producer || '').replace(/\s+/g, ' ').trim()
    if (!name || name === 'Unassigned' || name.toLowerCase() === owner.toLowerCase()) continue
    const r = by.get(name) || { name, n: 0, written: 0, farmers: 0, mix: 0, commission: 0, life: 0, pc: 0 }
    const p = Number(s.premium) || 0, line = revenueLine(s.line), fam = FAMILY.test(s.carrier || '')
    r.n++; r.written += p
    if (fam) { r.farmers += p; r.commission += p * (FARMERS_RATES.find((x) => x.key === line)?.rate || 0) }
    if (line === 'life') r.life++; else r.pc++
    by.set(name, r)
  }
  return [...by.values()].map((r) => ({ ...r, mix: r.written ? Math.round((r.farmers / r.written) * 100) : 0 })).sort((a, b) => b.written - a.written)
}

/** a person's result as text, citing the rules: to paste into a message if a result is questioned */
function proof(r: Row, f: { start_date: string; end_date: string }, going: boolean) {
  const yes = (b: boolean) => (b ? '✓' : '✗'), when = `${mdy(f.start_date)} – ${mdy(f.end_date)}${going ? ' (folio still in progress)' : ''}`
  const eOk = r.commission >= ELITE.commission && r.written >= ELITE.written && r.farmers >= ELITE.farmers && r.mix >= ELITE.mix, pOk = r.pc >= 1 && r.life >= 1
  return [
    `${r.name}: folio bonuses for ${when}`,
    `Per the Money-Making Monday bonus rules (Tier 3+ Elite $250; Tier 3A Performance $150).`,
    ``,
    `Tier 3+ Elite, $250: ${eOk ? 'EARNED' : 'not earned'}`,
    `${yes(r.commission >= ELITE.commission)} ${money0(r.commission)} agency commission (needs $1,500+)`,
    `${yes(r.written >= ELITE.written)} ${money0(r.written)} total written premium (needs $7,500+)`,
    `${yes(r.farmers >= ELITE.farmers && r.mix >= ELITE.mix)} ${money0(r.farmers)} Farmers premium at ${r.mix}% Farmers mix (needs $5,000+ at 60%+)`,
    `No life policy required.`,
    ``,
    `Tier 3A Performance, $150: ${pOk ? 'earned if 40+ points' : 'not earned'}`,
    `? 40+ points (confirm)`,
    `${yes(r.pc >= 1)} ${r.pc} P&C polic${r.pc === 1 ? 'y' : 'ies'} bound (needs 1)`,
    `${yes(r.life >= 1)} ${r.life} life polic${r.life === 1 ? 'y' : 'ies'} bound (needs at least 1; no life policy = no $150)`,
    ``,
    `From ${r.n} sold policies in AgencyZoom (by sold date). Agency commission estimated at the Farmers rates on Farmers and Foremost policies; brokered commission not included.`,
  ].join('\n')
}
function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false)
  return <button type="button" className="hgx-btn fbx-copy" title="Copy this result, with the reasons and the rules it’s based on" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 2000) } catch { window.prompt('Copy this:', text) } }}>{ok ? '✓ Copied' : '📋 Copy'}</button>
}

const Check = ({ ok, children }: { ok: boolean | null; children: React.ReactNode }) => <li className={ok == null ? 'maybe' : ok ? 'ok' : 'no'}><i aria-hidden="true">{ok == null ? '?' : ok ? '✓' : '✗'}</i><span>{children}</span></li>

export default function FolioBonuses({ owner }: { owner: string }) {
  const today = todayPacific()
  const { folios } = useFolio()
  const done = folios.filter((f) => f.end_date < today || !f.in_progress).sort((a, b) => b.start_date.localeCompare(a.start_date))
  const live = folios.find((f) => f.in_progress)
  const [pick, setPick] = useState<string>('')
  useEffect(() => { if (!pick && done[0]) setPick(done[0].start_date) }, [done, pick])
  const folio = folios.find((f) => f.start_date === pick) || done[0] || live
  const d = useAsync(async () => {
    if (!folio) return []
    const r = await supabase.from('policies_sold').select('producer, line, carrier, premium').gte('sale_date', folio.start_date).lte('sale_date', folio.end_date).limit(10000)
    if (r.error) throw r.error
    return rowsFor((r.data || []) as Sale[], owner)
  }, [folio?.start_date, folio?.end_date, owner])
  if (!folio) return null
  const rows = d.data || []
  const going = !!folio.in_progress && folio.end_date >= today
  const elite = rows.filter((r) => r.commission >= ELITE.commission && r.written >= ELITE.written && r.farmers >= ELITE.farmers && r.mix >= ELITE.mix)
  const perf = rows.filter((r) => r.pc >= 1 && r.life >= 1)
  const owed = elite.length * ELITE.cash
  return (
    <section className="hgx fbx" aria-label="Folio bonuses">
      <div className="hgx-head">
        <div><p className="hgx-kick">MONEY-MAKING MONDAY · FOLIO BONUSES</p><h2 className="hgx-title">💰 WHO EARNED A BONUS</h2></div>
        <div className="hgx-head-r">
          <label className="wb-day"><span>Folio</span>
            <select className="fld" value={folio.start_date} onChange={(e) => setPick(e.target.value)}>
              {[...(live ? [live] : []), ...done].map((f) => <option key={f.start_date} value={f.start_date}>{mdy(f.start_date).slice(0, 5)} – {mdy(f.end_date).slice(0, 5)}{f.in_progress ? ' (in progress)' : ''}</option>)}
            </select></label>
          <div className="hgx-score" title="Tier 3+ Elite bonuses earned this folio"><span>ELITE</span><b>{elite.length}</b></div>
        </div>
      </div>
      <p className="fbx-sum">{going ? 'This folio is still going: here’s where everyone stands so far. ' : ''}
        {elite.length ? <><b>{money0(owed)}</b> in Tier 3+ Elite ({elite.map((r) => r.name.split(' ')[0]).join(', ')})</> : 'No Tier 3+ Elite bonuses'}
        {' · '}{perf.length ? <>Tier 3A $150 possible for {perf.map((r) => r.name.split(' ')[0]).join(', ')} if they hit 40+ points</> : 'no Tier 3A (nobody wrote both a P&C and a life policy)'}.</p>
      <a className="fbx-rules" href={flyer} target="_blank" rel="noopener noreferrer" title="Open the bonus rules full size">
        <img src={flyer} alt="Money-Making Monday bonus rules: Tier 3A Performance Bonus, $150 cash (40+ points, bind 1 P&C policy, bind at least 1 life policy; no life policy, no $150). Tier 3+ Elite Bonus, $250 cash ($1,500+ agency commission, $7,500+ total written premium, $5,000+ premium with 60%+ Farmers mix; no life policy required)." />
        <span><b>📎 The bonus rules, as announced</b><small>Money-Making Monday: Tier 3A Performance ($150) and Tier 3+ Elite ($250). Every result below is checked against these. Tap to open full size.</small></span>
      </a>
      {d.error ? <p className="hgx-msg">Couldn’t read the folio’s sales.</p> : !d.data ? <p className="hgx-dim">Adding up the folio…</p> : !rows.length ? <p className="hgx-dim">No sales in this folio yet.</p> : (
        <div className="fbx-grid">{rows.map((r) => {
          const e = { c: r.commission >= ELITE.commission, w: r.written >= ELITE.written, f: r.farmers >= ELITE.farmers && r.mix >= ELITE.mix }
          const eOk = e.c && e.w && e.f, pOk = r.pc >= 1 && r.life >= 1
          const short = [!e.c && `commission ${money0(r.commission)} of ${money0(ELITE.commission)}`, !e.w && `written ${money0(r.written)} of ${money0(ELITE.written)}`, !e.f && (r.farmers < ELITE.farmers ? `Farmers premium ${money0(r.farmers)} of ${money0(ELITE.farmers)}` : `Farmers mix ${r.mix}% of ${ELITE.mix}%`)].filter(Boolean)
          return (
            <div key={r.name} className={'fbx-card' + (eOk ? ' won' : '')}>
              <div className="fbx-who"><div><b>{r.name}</b><small>{r.n} polic{r.n === 1 ? 'y' : 'ies'} · {money0(r.written)} written</small></div>
                <CopyBtn text={proof(r, folio, going)} /></div>
              <div className={'fbx-tier' + (eOk ? ' won' : '')}>
                <p className="fbx-t"><span>Tier 3+ Elite · {money0(ELITE.cash)}</span><b>{eOk ? (going ? 'ON TRACK ✓' : 'EARNED ✓') : going ? 'NOT YET' : 'NOT EARNED'}</b></p>
                <ul>
                  <Check ok={e.c}>{money0(r.commission)} agency commission <em>(needs {money0(ELITE.commission)})</em></Check>
                  <Check ok={e.w}>{money0(r.written)} total written premium <em>(needs {money0(ELITE.written)})</em></Check>
                  <Check ok={e.f}>{money0(r.farmers)} Farmers premium, {r.mix}% Farmers mix <em>(needs {money0(ELITE.farmers)} at {ELITE.mix}%+)</em></Check>
                </ul>
                <p className="fbx-why">{eOk ? `Why: every Elite requirement met${going ? ' so far' : ''}.` : `Why not: ${short.join(' · ')}.`}</p>
              </div>
              <div className={'fbx-tier' + (pOk ? ' maybe' : '')}>
                <p className="fbx-t"><span>Tier 3A Performance · {money0(PERF.cash)}</span><b>{pOk ? 'IF 40+ POINTS' : going ? 'NOT YET' : 'NOT EARNED'}</b></p>
                <ul>
                  <Check ok={null}>40+ points <em>(points aren’t tracked in Declara: confirm)</em></Check>
                  <Check ok={r.pc >= 1}>{r.pc} P&amp;C polic{r.pc === 1 ? 'y' : 'ies'} bound <em>(needs 1)</em></Check>
                  <Check ok={r.life >= 1}>{r.life} life polic{r.life === 1 ? 'y' : 'ies'} bound <em>(needs 1: no life, no $150)</em></Check>
                </ul>
                <p className="fbx-why">{pOk ? 'Why: a P&C and a life policy bound. Pay it if they hit 40+ points.' : `Why not: ${[r.pc < 1 && 'no P&C policy', r.life < 1 && 'no life policy'].filter(Boolean).join(' · ')}.`}</p>
              </div>
            </div>
          )
        })}</div>
      )}
      <p className="hgx-dim fbx-note">Agency commission is estimated from the Farmers rates (auto 9%, home 12%, business 15%, umbrella 7%, life 50%) on Farmers and Foremost policies; brokered commission isn’t recorded, so the real number can only be higher.</p>
    </section>
  )
}
