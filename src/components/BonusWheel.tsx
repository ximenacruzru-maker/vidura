// The bonus wheel on the Hunter Goal Scoreboard: reach every quest you set (or Shannon set for you) and the next day you
// spin for $5, $10 or $25 cash, lunch on Shannon or a surprise gift. Shows today's progress toward a spin, the wheel when
// one is earned, and the team's recent winners. The owner and admins mark prizes paid on the Agency goals board.
import { useEffect, useState } from 'react'
import { getSpins, goalDays, spinsOwed, spinWheel, WHEEL, WHEEL_FROM, markPaid, type Spin } from '../lib/bonus'
import { mdy, todayPacific } from '../lib/format'
import { useAsync } from '../lib/useAsync'

const COLORS = ['#ffd23f', '#14e6c8', '#2f5bff', '#ff7a45', '#39ff88']
const ICON: Record<string, string> = { '$5 cash': '💵', '$10 cash': '💵', '$25 cash': '💰', 'Lunch on Shannon': '🍔', 'Surprise gift': '🎁' }

function Wheel({ angle, spinning }: { angle: number; spinning: boolean }) {
  const R = 100, seg = 360 / WHEEL.length
  const pt = (deg: number, r = R) => { const a = ((deg - 90) * Math.PI) / 180; return [110 + r * Math.cos(a), 110 + r * Math.sin(a)] }
  return (
    <div className="bw-wheel">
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
  const d = useAsync(async () => {
    const spins = await getSpins()
    const [owed, now] = await Promise.all([spinsOwed(name, today, spins), today >= WHEEL_FROM ? goalDays(name, today, today) : Promise.resolve([])])
    return { spins, owed, todayMet: !!now[0]?.met, todaySet: !!now[0] }
  }, [name, today, tick])
  const [angle, setAngle] = useState(0), [spinning, setSpinning] = useState(false), [won, setWon] = useState<string | null>(null), [err, setErr] = useState('')
  useEffect(() => { if (!won) return; const t = setTimeout(() => setTick((n) => n + 1), 6000); return () => clearTimeout(t) }, [won])
  if (!d.data || today < WHEEL_FROM) return null
  const { spins, owed, todayMet, todaySet } = d.data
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
        <div><p className="hgx-kick">BONUS ROUND · CLEAR EVERY QUEST, SPIN TOMORROW</p><h2 className="hgx-title">🎡 WHEEL OF BONUSES</h2></div>
        {owed.length > 0 && <div className="hgx-score"><span>SPINS</span><b>{owed.length}</b></div>}
      </div>
      <div className="bw-body">
        {owed.length > 0 || won ? <>
          <Wheel angle={angle} spinning={spinning} />
          <div className="bw-side">
            {won ? <p className="bw-won"><b>YOU WON</b><span>{ICON[won]} {won}!</span><small>Shannon will get it to you. Nice work on {mdy(owed[0] || today).slice(0, 5)}.</small></p>
              : <p className="bw-ready"><b>SPIN READY!</b><span>You cleared every quest on {mdy(owed[0]).slice(0, 5)}.</span></p>}
            {!won && <button type="button" className="hgx-btn go bw-go" onClick={spin} disabled={spinning}>{spinning ? 'Spinning…' : '▶ SPIN THE WHEEL'}</button>}
            {err && <p className="hgx-msg">{err}</p>}
          </div>
        </> : <div className="bw-side bw-wait">
          <p className="bw-ready"><b>{todayMet ? 'QUEST CLEARED!' : 'NO SPIN YET'}</b>
            <span>{todayMet ? 'Every goal reached today: your spin unlocks tomorrow 🎉' : todaySet ? 'Reach every quest you set today and spin the wheel tomorrow.' : 'Set today’s quests above, reach them all, and spin tomorrow.'}</span></p>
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
    <div className="hgx-board"><div className="hgx-board-h"><p className="hgx-plan-k">🎡 BONUS WHEEL PAYOUTS · {owed.length} TO PAY</p></div>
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
