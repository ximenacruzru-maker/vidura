// The bonus wheel on the Hunter Goal Scoreboard: set a calls goal and a premium goal (or Shannon sets them for you), reach
// both, and the next day you get a spin for $5, $10 or $25 cash, lunch on Shannon or a surprise gift: spin it yourself, or Shannon spins it for you.
// Shows today's progress toward a spin, the spins earned, and the team's recent winners. The owner and admins mark prizes paid on the Agency goals board.
import { useEffect, useState } from 'react'
import { getSpins, goalDays, spinsOwed, spinWheel, spinWheelFor, teamGoalDays, WHEEL, WHEEL_FROM, markPaid, type Spin, type TeamDay } from '../lib/bonus'
import { supabase } from '../lib/supabase'
import { samePerson } from '../lib/goals'
import { mdy, money0, prevWorkday, todayPacific } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { SeasonEmoji } from './SeasonIcon'

const COLORS = ['#ffd23f', '#14e6c8', '#2f5bff', '#ff7a45', '#39ff88']
const ICON: Record<string, string> = { '$5 cash': '💵', '$10 cash': '💵', '$25 cash': '💰', 'Lunch on Shannon': '🍔', 'Surprise gift': '🎁' }

function Wheel({ angle, spinning, idle }: { angle: number; spinning: boolean; idle?: boolean }) {
  const R = 100, seg = 360 / WHEEL.length
  const pt = (deg: number, r = R) => { const a = ((deg - 90) * Math.PI) / 180; return [110 + r * Math.cos(a), 110 + r * Math.sin(a)] }
  return (
    <div className={'bw-wheel' + (idle ? ' idle' : '')}>
      <span className="bw-pin" aria-hidden="true">▼</span>
      <svg viewBox="0 0 220 220" style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4.6s cubic-bezier(.12,.75,.12,1)' : 'none' }} aria-hidden="true">
        {WHEEL.map((p, i) => {
          const [x1, y1] = pt(i * seg), [x2, y2] = pt((i + 1) * seg), [tx, ty] = pt(i * seg + seg / 2, 62)
          return (
            <g key={p}>
              <path d={`M110 110 L${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2} Z`} fill={COLORS[i % COLORS.length]} stroke="#030a24" strokeWidth="3" />
              <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${i * seg + seg / 2} ${tx} ${ty})`} fontSize="10.5" fontWeight="900" fill="#030a24">{ICON[p]} {p.replace('Lunch on Shannon', 'Lunch').replace('Surprise gift', 'Gift')}</text>
            </g>
          )
        })}
        <circle cx="110" cy="110" r="16" fill="#030a24" stroke="#ffd23f" strokeWidth="3" />
      </svg>
    </div>
  )
}

export default function BonusWheel({ name }: { name: string }) {
  const today = todayPacific()
  const [tick, setTick] = useState(0)
  // check back every minute, so a spin Shannon gives shows up on its own
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(t) }, [])
  const d = useAsync(async () => {
    const spins = await getSpins()
    const [owed, now] = await Promise.all([spinsOwed(name, today, spins), today >= WHEEL_FROM ? goalDays(name, today, today) : Promise.resolve([])])
    return { spins, owed, todayMet: !!now[0]?.spin, todayBoth: !!now[0]?.met, todaySet: !!now[0]?.set }
  }, [name, today, tick])
  const [angle, setAngle] = useState(0), [spinning, setSpinning] = useState(false), [won, setWon] = useState<string | null>(null), [err, setErr] = useState('')
  useEffect(() => { if (!won) return; const t = setTimeout(() => setTick((n) => n + 1), 6000); return () => clearTimeout(t) }, [won])
  if (!d.data || today < WHEEL_FROM) return null
  const { spins, owed, todayMet, todayBoth, todaySet } = d.data
  const spin = async () => {
    setErr(''); setWon(null)
    try {
      const r = await spinWheel(owed[0])
      const i = Math.max(0, WHEEL.indexOf(r.prize)), seg = 360 / WHEEL.length
      // land the prize's slice under the pin at the top, after six full turns
      setSpinning(true)
      setAngle((a) => a - (a % 360) + 360 * 6 + (360 - (i * seg + seg / 2)))
      setTimeout(() => { setSpinning(false); setWon(r.prize) }, 4700)
    } catch (e: any) { setErr(e?.message || String(e)) }
  }
  const recent = spins.slice(0, 6)
  return (
    <section className="hgx bw" aria-label="Bonus wheel">
      <div className="hgx-head">
        <div><p className="hgx-kick">BONUS ROUND · HIT YOUR CALLS AND PREMIUM GOALS, SPIN TOMORROW</p><h2 className="hgx-title"><SeasonEmoji e="🎡" /> WHEEL OF BONUSES</h2></div>
        {owed.length > 0 && <div className="hgx-score"><span>SPINS</span><b>{owed.length}</b></div>}
      </div>
      <div className="bw-body">
        {owed.length > 0 || won ? <>
          <Wheel angle={angle} spinning={spinning} />
          <div className="bw-side">
            {won ? <p className="bw-won"><b>YOU WON</b><span>{ICON[won]} {won}!</span><small>Shannon will get it to you. Nice work on {mdy(owed[0] || today).slice(0, 5)}.</small></p>
              : <p className="bw-ready"><b>SPIN READY!</b><span>You hit your calls and premium goals on {mdy(owed[0]).slice(0, 5)}. Spin it now, or Shannon can spin it for you.</span></p>}
            {!won && <button type="button" className="hgx-btn go bw-go" onClick={spin} disabled={spinning}>{spinning ? 'Spinning…' : '▶ SPIN THE WHEEL'}</button>}
            {err && <p className="hgx-msg">{err}</p>}
          </div>
        </> : <div className="bw-side bw-wait">
          <p className="bw-ready"><b>{todayMet ? 'QUEST CLEARED!' : 'NO SPIN YET'}</b>
            <span>{todayMet ? 'Calls and premium goals both reached today: your spin unlocks tomorrow 🎉' : todayBoth ? 'Goal reached, but a spin needs both a calls goal and a premium goal, both reached.' : todaySet ? 'Reach both your calls goal and your premium goal today to spin tomorrow (a spin needs both).' : 'Set a calls goal and a premium goal above, reach both, and spin tomorrow.'}</span></p>
          <ul className="bw-prizes">{WHEEL.map((p, i) => <li key={p} style={{ borderColor: COLORS[i] }}>{ICON[p]} {p}</li>)}</ul>
        </div>}
      </div>
      {recent.length > 0 && <div className="hgx-board"><p className="hgx-plan-k">RECENT WINNERS</p>
        <ul className="bw-list">{recent.map((s) => <li key={s.id}><b>{s.name.split(' ')[0]}</b><span>{ICON[s.prize]} {s.prize}</span><small>{mdy(s.day).slice(0, 5)}{s.paid ? ' · paid ✓' : ''}</small></li>)}</ul></div>}
    </section>
  )
}

/** the owner and admins: every prize won, to pay out and tick off */
export function BonusPayouts() {
  const [tick, setTick] = useState(0)
  const d = useAsync(() => getSpins(), [tick])
  const spins: Spin[] = d.data || []
  if (!spins.length) return null
  const owed = spins.filter((s) => !s.paid)
  const toggle = async (s: Spin) => { try { await markPaid(s.id, !s.paid); setTick((n) => n + 1) } catch (e: any) { alert(e?.message || e) } }
  return (
    <div className="hgx-board"><div className="hgx-board-h"><p className="hgx-plan-k"><SeasonEmoji e="🎡" /> BONUS WHEEL PAYOUTS · {owed.length} TO PAY</p></div>
      <div className="tbl-wrap"><table className="hgx-tbl">
        <thead><tr><th>Who</th><th>Prize</th><th>Goals reached</th><th>Spun</th><th>Paid</th></tr></thead>
        <tbody>{spins.slice(0, 40).map((s) => (
          <tr key={s.id}><td className="strong">{s.name}</td><td>{ICON[s.prize]} {s.prize}</td><td>{mdy(s.day)}</td><td>{mdy(s.spun_at.slice(0, 10))}</td>
            <td><label className="bw-paid"><input type="checkbox" checked={s.paid} onChange={() => toggle(s)} /> {s.paid ? 'Paid' : 'Not yet'}</label></td></tr>
        ))}</tbody>
      </table></div>
    </div>
  )
}

/** Shannon's Space: the wheel, and for any day who earned a spin (reached every goal in effect for them that day), what
 *  they did against each goal, and whether they've spun and what they won. Spins waiting across every day are counted too. */
export function WheelBoard() {
  const today = todayPacific()
  const [day, setDay] = useState(() => (prevWorkday(today) < WHEEL_FROM ? today : prevWorkday(today)))
  const [tick, setTick] = useState(0)
  const [angle, setAngle] = useState(0), [spinning, setSpinning] = useState<string | null>(null), [won, setWon] = useState<{ name: string; prize: string } | null>(null), [err, setErr] = useState('')
  const d = useAsync(async () => {
    const [spins, rows, team] = await Promise.all([
      getSpins(),
      teamGoalDays(WHEEL_FROM, today),
      supabase.from('staff_accounts').select('display_name, producer_name, role').eq('active', true).neq('role', 'owner').neq('role', 'new_hire')
        .then((r) => ((r.data || []) as { display_name: string | null; producer_name: string | null }[]).map((x) => x.producer_name || x.display_name || '').filter(Boolean)),
    ])
    return { spins, rows, team: [...new Set(team)].sort() }
  }, [today, tick])
  if (today < WHEEL_FROM) return null
  if (!d.data) return <section className="hgx bw"><p className="hgx-dim">Loading the wheel…</p></section>
  const { spins, rows, team } = d.data
  const spun = (n: string, dd: string) => spins.find((s) => s.day === dd && samePerson(s.name, n))
  const names = [...new Set([...team, ...rows.filter((r) => r.day === day).map((r) => r.name)])].sort()
  const list = names.map((n) => ({ n, r: rows.find((x) => x.day === day && x.name === n) as TeamDay | undefined, s: spun(n, day) }))
    .sort((a, b) => Number(!!b.r?.spin) - Number(!!a.r?.spin) || a.n.localeCompare(b.n))
  const earned = list.filter((x) => x.r?.spin)
  const live = day === today
  const waiting = rows.filter((r) => r.spin && r.day < today && !spun(r.name, r.day))
  const ready = live ? [] : earned.filter((x) => !x.s)
  const spinFor = async (name: string) => {
    setErr(''); setWon(null)
    try {
      const r = await spinWheelFor(name, day)
      const i = Math.max(0, WHEEL.indexOf(r.prize)), seg = 360 / WHEEL.length
      setSpinning(name)
      setAngle((a) => a - (a % 360) + 360 * 6 + (360 - (i * seg + seg / 2)))
      setTimeout(() => { setSpinning(null); setWon({ name, prize: r.prize }); setTick((n) => n + 1) }, 4700)
    } catch (e: any) { setErr(e?.message || String(e)) }
  }
  return (
    <section className="hgx bw wb" aria-label="Bonus wheel: who earns a spin">
      <div className="hgx-head">
        <div><p className="hgx-kick">BONUS ROUND · CALLS GOAL + PREMIUM GOAL REACHED = ONE SPIN THE NEXT DAY</p><h2 className="hgx-title"><SeasonEmoji e="🎡" /> WHO EARNS A SPIN</h2></div>
        <div className="hgx-head-r">
          <label className="wb-day"><span>Day</span><input type="date" className="fld" value={day} min={WHEEL_FROM} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
          <div className="hgx-score" title="Spins earned and not spun yet, every day so far"><span>WAITING</span><b>{waiting.length}</b></div>
        </div>
      </div>
      <div className="bw-body">
        <Wheel angle={angle} spinning={!!spinning} idle={!spinning && !won && angle === 0} />
        <div className="bw-side">
          {won && <p className="bw-won"><b>{won.name.split(' ')[0].toUpperCase()} WON</b><span>{ICON[won.prize]} {won.prize}!</span></p>}
          {!live && <p className="wb-ready">{ready.length ? `🎡 ${ready.length} spin${ready.length === 1 ? '' : 's'} to give for ${mdy(day).slice(0, 5)}` : earned.length ? `Every spin for ${mdy(day).slice(0, 5)} is done ✓` : ''}</p>}
          {err && <p className="hgx-msg">{err}</p>}
          <p className="bw-ready"><b>{earned.length ? `${earned.length} ${live ? 'ON TRACK FOR' : 'EARNED'} A SPIN` : live ? 'NO ONE YET TODAY' : 'NO SPINS EARNED'}</b>
            <span>{live ? `Today, ${mdy(today)}: whoever reaches both their calls and premium goals spins tomorrow.` : `${mdy(day)}: calls and premium goals both reached that day, spun the next.`}</span></p>
          <ul className="wb-list">{list.map(({ n, r, s }) => (
            <li key={n} className={r?.spin ? 'won' : r?.set ? 'miss' : 'none'}>
              <b>{n}</b>
              <span className="wb-g">{r?.set ? <>{r.callGoal != null && <>📞 {r.calls}/{r.callGoal}</>}{r.callGoal != null && r.premGoal != null && ' · '}{r.premGoal != null && <>💵 {money0(r.premium)}/{money0(r.premGoal)}</>}</> : 'No goals set'}</span>
              <em>{r?.spin ? (s ? `🎡 Spun: ${ICON[s.prize] || ''} ${s.prize}${s.paid ? ' · paid ✓' : ''}` : live ? '🎡 Spin unlocks tomorrow'
                : <button type="button" className="hgx-btn go wb-spin" disabled={!!spinning} onClick={() => spinFor(n)}>{spinning === n ? 'Spinning…' : `▶ Spin for ${n.split(' ')[0]}`}</button>) : r?.met ? 'Needs a calls and a premium goal' : r?.set ? (live ? 'Still going' : 'Missed a goal') : '—'}</em>
            </li>))}</ul>
          {waiting.length > 0 && <p className="hgx-dim wb-wait">Waiting to spin: {waiting.map((w) => `${w.name.split(' ')[0]} (${mdy(w.day).slice(0, 5)})`).join(', ')}</p>}
        </div>
      </div>
      <PrizesToPay spins={spins} onChange={() => setTick((n) => n + 1)} />
    </section>
  )
}

/** Shannon's list of prizes to pay out: every prize won (whoever spun it) not marked paid yet, oldest first, with the
 *  ones already paid listed under it */
function PrizesToPay({ spins, onChange }: { spins: Spin[]; onChange: () => void }) {
  const [busy, setBusy] = useState<number | null>(null)
  const owed = spins.filter((s) => !s.paid).sort((a, b) => a.spun_at.localeCompare(b.spun_at))
  const paid = spins.filter((s) => s.paid).slice(0, 8)
  const cash = owed.reduce((t, s) => t + (Number((s.prize.match(/\d+/) || [])[0]) || 0), 0)
  const toggle = async (s: Spin) => { setBusy(s.id); try { await markPaid(s.id, !s.paid); onChange() } catch (e: any) { alert(e?.message || e) } finally { setBusy(null) } }
  return (
    <div className="hgx-board wb-pay">
      <div className="hgx-board-h"><p className="hgx-plan-k">💸 PRIZES TO PAY · {owed.length ? `${owed.length} OWED${cash ? ` · ${money0(cash)} CASH` : ''}` : 'ALL PAID ✓'}</p></div>
      {owed.length ? <ul className="wb-paylist">{owed.map((s) => (
        <li key={s.id}><b>{s.name}</b><span>{ICON[s.prize]} {s.prize}</span><small>goals {mdy(s.day).slice(0, 5)} · spun {mdy(s.spun_at.slice(0, 10)).slice(0, 5)}</small>
          <button type="button" className="hgx-btn go" disabled={busy === s.id} onClick={() => toggle(s)}>✓ Mark paid</button></li>))}</ul>
        : <p className="hgx-dim" style={{ margin: 0 }}>Nothing to pay right now.</p>}
      {paid.length > 0 && <p className="hgx-dim wb-paid">Paid: {paid.map((s) => <span key={s.id}>{s.name.split(' ')[0]} {ICON[s.prize]} {s.prize} <button type="button" className="linkbtn" disabled={busy === s.id} onClick={() => toggle(s)}>undo</button></span>)}</p>}
    </div>
  )
}
