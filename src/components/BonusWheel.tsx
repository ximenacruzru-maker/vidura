// The bonus wheel (or slots: each spin randomly plays the lit-up wheel or the slot machine) on the Hunter Goal Scoreboard: from 12/21, make 100 calls and write $1,000 in premium in a day and the
// next day you get a spin for $5, $10 or $25 cash, lunch on Shannon or a surprise gift: spin it yourself, or Shannon
// spins it for you (he can spin for anyone he thinks deserves it). Every week (Monday to Sunday) also needs 1 completed
// life app: miss it and new spins lock the next week until that week's app is done. The spin plays full screen, with sound.
// Shows today's progress toward a spin, this week's life app, the spins earned, and the team's recent winners. The
// owner and admins mark prizes paid on the Agency goals board.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CALLS_NEED, getLifeApps, getSpins, goalDays, lifeWeek, markLifeApp, PREM_NEED, RULE_FROM, spinsOwed, spinWheel, spinWheelFor, teamGoalDays, unmarkLifeApp, weekOf, WHEEL, WHEEL_FROM, markPaid, type LifeApp, type Spin, type TeamDay } from '../lib/bonus'
import { supabase } from '../lib/supabase'
import { samePerson } from '../lib/goals'
import { addDays, mdy, money0, prevWorkday, todayPacific } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { SeasonEmoji } from './SeasonIcon'
import { primeWheelSound, slotSound, spinSound } from '../lib/wheelSound'

const COLORS = ['#ffd23f', '#14e6c8', '#2f5bff', '#ff7a45', '#39ff88']
const ICON: Record<string, string> = { '$5 cash': '💵', '$10 cash': '💵', '$25 cash': '💰', 'Lunch on Shannon': '🍔', 'Surprise gift': '🎁' }

// The bonus slot machine: three reels in a lit-up cabinet. Every pull wins: the server picks the prize, and the reels
// land three of a kind on it.
const SYM: Record<string, { e: string; t: string }> = { '$5 cash': { e: '💵', t: '$5' }, '$10 cash': { e: '💵', t: '$10' }, '$25 cash': { e: '💰', t: '$25' }, 'Lunch on Shannon': { e: '🍔', t: 'LUNCH' }, 'Surprise gift': { e: '🎁', t: 'GIFT' } }
const STOPS = [1.8, 2.8, 4.4] // seconds until each reel stops (the last one makes them wait)
const IDLE = ['$25 cash', 'Lunch on Shannon', 'Surprise gift']
const BULBS = 30
function Cell({ p }: { p: string }) { const x = SYM[p] || { e: '⭐', t: p }; return <span className="sl-cell"><i>{x.e}</i><b>{x.t}</b></span> }
/** a reel's strip: symbols scrolling past, ending on [above, the prize on the payline, below] */
function strip(r: number, prize: string) {
  const n = WHEEL.length, at = Math.max(0, WHEEL.indexOf(prize))
  const fill = Array.from({ length: 14 + r * 7 }, (_, i) => WHEEL[(i * 2 + r * 3) % n])
  return [...fill, WHEEL[(at + n - 1) % n], prize, WHEEL[(at + 1) % n]]
}
function Slots({ mode, prize, big }: { mode: 'idle' | 'spin' | 'win'; prize?: string; big?: boolean }) {
  const [go, setGo] = useState(mode !== 'spin')
  useEffect(() => { if (mode !== 'spin') return; const f = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true))); return () => cancelAnimationFrame(f) }, [mode])
  const reels = [0, 1, 2].map((r) => strip(r, mode === 'idle' ? IDLE[r] : prize || IDLE[r]))
  const bulbs = Array.from({ length: BULBS }, (_, i) => {
    // around the cabinet's edge, clockwise from the top-left corner
    const t = (i / BULBS) * 4, side = Math.floor(t), k = t - side
    const [x, y] = side === 0 ? [k, 0] : side === 1 ? [1, k] : side === 2 ? [1 - k, 1] : [0, 1 - k]
    return <span key={i} className="sl-bulb" style={{ left: x * 100 + '%', top: y * 100 + '%', ['--i' as string]: i, ['--n' as string]: BULBS }} />
  })
  return (
    <div className={`sl sl-${mode}` + (big ? ' big' : '')} aria-hidden="true">
      <div className="sl-cab">
        {bulbs}
        <p className="sl-top">🎰 BONUS SLOTS</p>
        <div className="sl-glass">
          {reels.map((list, r) => (
            <div key={r} className="sl-reel">
              <div className="sl-strip" style={{ transform: `translateY(${go ? -((list.length - 3) / list.length) * 100 : 0}%)`, transition: mode === 'spin' && go ? `transform ${STOPS[r]}s cubic-bezier(.25,.1,.2,1.06)` : 'none' }}>
                {list.map((p, i) => <Cell key={i} p={p} />)}
              </div>
            </div>
          ))}
          <span className="sl-line" />
        </div>
        <p className="sl-tag">{mode === 'win' ? '★ WINNER ★' : 'EVERY PULL WINS!'}</p>
      </div>
      <span className="sl-lever"><i /></span>
    </div>
  )
}

/** the pull, full screen: the slot machine huge in the middle, reels whirring and stopping one by one, then the prize
 *  with coins pouring down. Opened by a Spin button once the server has picked the prize; Done (or Esc) closes it. */
function WheelShow({ who, prize, onClose }: { who: string; prize: string; onClose: () => void }) {
  // each spin is a surprise: sometimes the lit-up wheel, sometimes the slot machine (the prize is the server's either way)
  const [kind] = useState(() => (Math.random() < 0.5 ? 'wheel' : 'slots'))
  return kind === 'wheel' ? <WheelSpin who={who} prize={prize} onClose={onClose} /> : <SlotSpin who={who} prize={prize} onClose={onClose} />
}

function useEscToClose(done: boolean, onClose: () => void) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && done) onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [done, onClose])
}

const RIM_BULBS = 28
/** the wheel, casino style: a gold rim of marquee bulbs that stays still while the wheel turns. The bulbs twinkle when
 *  it's waiting, chase around fast while it spins (`lights="spin"`), and all flash on a win (`lights="win"`), when the
 *  winning slice (`hit`) blinks too. */
function Wheel({ angle, spinning, idle, lights, hit }: { angle: number; spinning: boolean; idle?: boolean; lights?: 'spin' | 'win'; hit?: number }) {
  const R = 100, seg = 360 / WHEEL.length
  const pt = (deg: number, r = R) => { const a = ((deg - 90) * Math.PI) / 180; return [110 + r * Math.cos(a), 110 + r * Math.sin(a)] }
  return (
    <div className={'bw-wheel' + (idle ? ' idle' : '') + (lights ? ' lit-' + lights : '')}>
      <span className="bw-pin" aria-hidden="true">▼</span>
      <svg viewBox="0 0 220 220" style={{ transform: `rotate(${angle}deg)`, transition: spinning ? `transform ${SPIN_S}s cubic-bezier(.12,.75,.12,1)` : 'none' }} aria-hidden="true">
        {WHEEL.map((p, i) => {
          const [x1, y1] = pt(i * seg, 96), [x2, y2] = pt((i + 1) * seg, 96), [tx, ty] = pt(i * seg + seg / 2, 60), [px, py] = pt(i * seg, 88)
          return (
            <g key={p} className={hit === i ? 'bw-hit' : undefined}>
              <path d={`M110 110 L${x1} ${y1} A96 96 0 0 1 ${x2} ${y2} Z`} fill={COLORS[i % COLORS.length]} stroke="#030a24" strokeWidth="3" />
              <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${i * seg + seg / 2} ${tx} ${ty})`} fontSize="10" fontWeight="900" fill="#030a24">{ICON[p]} {p.replace('Lunch on Shannon', 'Lunch').replace('Surprise gift', 'Gift')}</text>
              <circle cx={px} cy={py} r="3" fill="#fff6d0" stroke="#8a5a00" strokeWidth="1" />
            </g>
          )
        })}
        <circle cx="110" cy="110" r="18" fill="url(#bw-hub)" stroke="#fff6d0" strokeWidth="2" />
        <text x="110" y="111" textAnchor="middle" dominantBaseline="middle" fontSize="16" fill="#030a24">★</text>
        <defs><radialGradient id="bw-hub"><stop offset="0" stopColor="#fff3b0" /><stop offset=".6" stopColor="#ffd23f" /><stop offset="1" stopColor="#b07800" /></radialGradient></defs>
      </svg>
      <svg className="bw-rim" viewBox="0 0 220 220" aria-hidden="true">
        <circle cx="110" cy="110" r="103.5" fill="none" stroke="#b07800" strokeWidth="13" />
        <circle cx="110" cy="110" r="103.5" fill="none" stroke="#ffd23f" strokeWidth="9" />
        {Array.from({ length: RIM_BULBS }, (_, i) => {
          const [x, y] = pt((i * 360) / RIM_BULBS, 103.5)
          return <circle key={i} className="bw-bulb" cx={x} cy={y} r="3.4" style={{ ['--i' as string]: i, ['--n' as string]: RIM_BULBS }} />
        })}
      </svg>
    </div>
  )
}

const SPIN_S = 4.6
/** the wheel spin, full screen: the wheel huge in the middle, bulbs chasing and clicking as it turns, then the prize */
function WheelSpin({ who, prize, onClose }: { who: string; prize: string; onClose: () => void }) {
  const [angle, setAngle] = useState(0), [done, setDone] = useState(false)
  useEffect(() => {
    const i = Math.max(0, WHEEL.indexOf(prize)), seg = 360 / WHEEL.length
    // six full turns, landing the prize's slice under the pin at the top
    const to = 360 * 6 + (360 - (i * seg + seg / 2))
    const f = requestAnimationFrame(() => { setAngle(to); spinSound(to, SPIN_S, WHEEL.length) })
    const t = setTimeout(() => setDone(true), SPIN_S * 1000 + 150)
    return () => { cancelAnimationFrame(f); clearTimeout(t) }
  }, [prize])
  useEscToClose(done, onClose)
  const first = who.split(' ')[0]
  return createPortal(
    <div className={'bwx' + (done ? ' done' : '')} role="dialog" aria-modal="true" aria-label={`Bonus wheel spin for ${who}`}>
      <div className="bwx-box">
        <p className="bwx-who">🎡 {done ? `${first.toUpperCase()} WON` : `SPINNING FOR ${first.toUpperCase()}…`}</p>
        <div className="bwx-wheel"><Wheel angle={angle} spinning lights={done ? 'win' : 'spin'} hit={done ? Math.max(0, WHEEL.indexOf(prize)) : undefined} /></div>
        {done && <p className="bwx-won"><span>{ICON[prize]} {prize}!</span></p>}
        {done && <button type="button" className="hgx-btn go bwx-close" onClick={onClose} autoFocus>Done</button>}
      </div>
    </div>, document.body)
}

/** the slot machine pull, full screen: the reels whirring and stopping one by one, then the prize with coins pouring down */
function SlotSpin({ who, prize, onClose }: { who: string; prize: string; onClose: () => void }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    const f = requestAnimationFrame(() => slotSound(STOPS))
    const t = setTimeout(() => setDone(true), STOPS[2] * 1000 + 250)
    return () => { cancelAnimationFrame(f); clearTimeout(t) }
  }, [prize])
  useEscToClose(done, onClose)
  const [coins] = useState(() => Array.from({ length: 46 }, (_, i) => ({ left: (i * 41) % 100, delay: (i % 12) * 0.14 + (i > 23 ? 0.9 : 0), dur: 1.8 + ((i * 7) % 6) * 0.25, size: 22 + ((i * 13) % 20) })))
  const first = who.split(' ')[0]
  // drawn at the page's top level, so no card around the button can clip it
  return createPortal(
    <div className={'bwx' + (done ? ' done' : '')} role="dialog" aria-modal="true" aria-label={`Bonus slots pull for ${who}`}>
      {done && <div className="sl-coins" aria-hidden="true">{coins.map((c, i) => <i key={i} style={{ left: c.left + '%', animationDelay: c.delay + 's', animationDuration: c.dur + 's', fontSize: c.size }}>🪙</i>)}</div>}
      <div className="bwx-box">
        <p className="bwx-who">🎰 {done ? `${first.toUpperCase()} WON` : `PULLING FOR ${first.toUpperCase()}…`}</p>
        <div className="bwx-slots"><Slots mode={done ? 'win' : 'spin'} prize={prize} big /></div>
        {done && <p className="bwx-won"><span>{ICON[prize]} {prize}!</span></p>}
        {done && <button type="button" className="hgx-btn go bwx-close" onClick={onClose} autoFocus>Done</button>}
      </div>
    </div>, document.body)
}

/** the picture on the cards: the wheel and the slot machine take turns, since a spin can be either */
function Machine({ won }: { won?: string | null }) {
  const [k, setK] = useState(0)
  useEffect(() => { const t = setInterval(() => setK((n) => n + 1), 7000); return () => clearInterval(t) }, [])
  return <div className="bw-machine" key={k % 2}>{k % 2 ? <Wheel angle={0} spinning={false} idle={!won} /> : <Slots mode={won ? 'win' : 'idle'} prize={won || undefined} />}</div>
}

const wd = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric', timeZone: 'UTC' })
type Week = ReturnType<typeof lifeWeek>
/** a producer's day so far against the spin (100 calls and $1,000), and this week's life app */
function TodayQuest({ calls, premium, week, today }: { calls: number; premium: number; week: Week; today: string }) {
  const bar = (v: number, of: number) => <i style={{ width: `${Math.min(100, Math.round((v / of) * 100))}%` }} />
  return (
    <div className="bw-quest" aria-label={`Today, ${mdy(today)}`}>
      <div className={'bw-q' + (calls >= CALLS_NEED ? ' ok' : '')}><span>📞 Calls today</span><b>{calls}<small>/{CALLS_NEED}</small></b><span className="bw-qbar">{bar(calls, CALLS_NEED)}</span></div>
      <div className={'bw-q' + (premium >= PREM_NEED ? ' ok' : '')}><span>💵 Premium today</span><b>{money0(premium)}<small>/{money0(PREM_NEED)}</small></b><span className="bw-qbar">{bar(premium, PREM_NEED)}</span></div>
      <div className={'bw-q life' + (week.done ? ' ok' : week.locked ? ' lock' : '')}><span>❤️ Life app · week of {wd(week.from)}</span><b>{week.done ? 'Done ✓' : 'Still needed'}</b>
        <small className="bw-qnote">{week.done ? `Completed ${wd(week.done.day)}` : week.locked ? '🔒 Last week’s was missed: new spins are locked until this one’s done' : `1 completed app by ${wd(week.to)}`}</small></div>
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
    const [owed, now, apps] = await Promise.all([spinsOwed(name, today, spins), today >= WHEEL_FROM ? goalDays(name, today, today) : Promise.resolve([]),
      getLifeApps(addDays(weekOf(today), -7), addDays(weekOf(today), 6))])
    return { spins, owed, todayMet: !!now[0]?.spin, todayBoth: !!now[0]?.met, todaySet: !!now[0]?.set, calls: now[0]?.calls || 0, premium: now[0]?.premium || 0, week: lifeWeek(name, today, apps) }
  }, [name, today, tick])
  const [spinning, setSpinning] = useState(false), [won, setWon] = useState<string | null>(null), [show, setShow] = useState<string | null>(null), [err, setErr] = useState('')
  useEffect(() => { if (!won || show) return; const t = setTimeout(() => setTick((n) => n + 1), 6000); return () => clearTimeout(t) }, [won, show])
  if (!d.data || today < WHEEL_FROM) return null
  const { spins, owed, todayMet, todayBoth, todaySet, calls, premium, week } = d.data
  const newRule = today >= RULE_FROM
  const spin = async () => {
    setErr(''); setWon(null); primeWheelSound(); setSpinning(true)
    try {
      const r = await spinWheel(owed[0])
      // the spin plays full screen; the prize shows here once it's closed
      setShow(r.prize); setWon(r.prize)
    } catch (e: any) { setErr(e?.message || String(e)) }
    setSpinning(false)
  }
  const recent = spins.slice(0, 6)
  return (
    <section className="hgx bw" aria-label="Bonus wheel">
      <div className="hgx-head">
        <div><p className="hgx-kick">BONUS ROUND · {CALLS_NEED} CALLS + {money0(PREM_NEED)} PREMIUM IN A DAY = A SPIN TOMORROW · 1 LIFE APP EVERY WEEK</p><h2 className="hgx-title"><SeasonEmoji e="🎰" /> WHEEL OR SLOTS</h2></div>
        {owed.length > 0 && <div className="hgx-score"><span>SPINS</span><b>{owed.length}</b></div>}
      </div>
      {newRule ? <TodayQuest calls={calls} premium={premium} week={week} today={today} /> : <p className="bw-rule-note">New rule from Mon 12/21: {CALLS_NEED} calls + {money0(PREM_NEED)} premium in a day earns a spin, and every week needs 1 completed life app.</p>}
      <div className="bw-body">
        {owed.length > 0 || won ? <>
          <Machine won={won} />
          <div className="bw-side">
            {won ? <p className="bw-won"><b>YOU WON</b><span>{ICON[won]} {won}!</span><small>Shannon will get it to you. Nice work on {mdy(owed[0] || today).slice(0, 5)}.</small></p>
              : <p className="bw-ready"><b>SPIN READY!</b><span>You earned a spin on {mdy(owed[0]).slice(0, 5)}. Spin it now, or Shannon can spin it for you.</span></p>}
            {!won && <button type="button" className="hgx-btn go bw-go" onClick={spin} disabled={spinning}>{spinning ? 'Pulling…' : '🎰 PULL THE LEVER'}</button>}
            {err && <p className="hgx-msg">{err}</p>}
          </div>
        </> : <div className="bw-side bw-wait">
          <p className="bw-ready"><b>{todayMet ? 'QUEST CLEARED!' : 'NO SPIN YET'}</b>
            <span>{newRule
              ? (todayMet ? 'You earned a spin today: it unlocks tomorrow 🎉' : week.locked ? 'New spins are locked until this week’s life app is done.' : `Reach ${CALLS_NEED} calls and ${money0(PREM_NEED)} in premium today to spin tomorrow.`)
              : (todayMet ? 'You earned a spin today: it unlocks tomorrow 🎉' : todayBoth ? 'Goal reached, but a spin needs both a calls goal and a premium goal reached, or a life policy sold.' : todaySet ? 'Sell a life policy, or reach both your calls goal and your premium goal, today to spin tomorrow.' : 'Sell a life policy, or set a calls goal and a premium goal above and reach both, and spin tomorrow.')}</span></p>
          <ul className="bw-prizes">{WHEEL.map((p, i) => <li key={p} style={{ borderColor: COLORS[i] }}>{ICON[p]} {p}</li>)}</ul>
        </div>}
      </div>
      {show && <WheelShow who={name} prize={show} onClose={() => { setShow(null); setTick((n) => n + 1) }} />}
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
    <div className="hgx-board"><div className="hgx-board-h"><p className="hgx-plan-k"><SeasonEmoji e="🎰" /> BONUS WHEEL PAYOUTS · {owed.length} TO PAY</p></div>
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
  const [spinning, setSpinning] = useState<string | null>(null), [show, setShow] = useState<{ name: string; prize: string } | null>(null), [err, setErr] = useState('')
  const d = useAsync(async () => {
    const [spins, rows, team, apps] = await Promise.all([
      getSpins(),
      teamGoalDays(WHEEL_FROM, today),
      supabase.from('staff_accounts').select('display_name, producer_name, role').eq('active', true).neq('role', 'owner').neq('role', 'new_hire')
        .then((r) => ((r.data || []) as { display_name: string | null; producer_name: string | null; role: string | null }[]).map((x) => ({ n: x.producer_name || x.display_name || '', role: x.role || '' })).filter((x) => x.n)),
      getLifeApps(addDays(weekOf(WHEEL_FROM), -7), addDays(weekOf(today), 6)),
    ])
    // the weekly life app is for the producers (admins who sell too), not the VA or the SDRs
    const producers = [...new Set(team.filter((x) => x.role === 'producer' || x.role === 'admin').map((x) => x.n))].sort()
    return { spins, rows, apps, producers, team: [...new Set(team.map((x) => x.n))].sort() }
  }, [today, tick])
  if (today < WHEEL_FROM) return null
  if (!d.data) return <section className="hgx bw"><p className="hgx-dim">Loading the wheel…</p></section>
  const { spins, rows, team, apps, producers } = d.data
  const newRule = day >= RULE_FROM
  const spun = (n: string, dd: string) => spins.find((s) => s.day === dd && samePerson(s.name, n))
  // everyone on the team, plus anyone else with goals or a life sale that day (one line each)
  const names = [...team]
  for (const r of rows) if (r.day === day && !names.some((n) => samePerson(n, r.name))) names.push(r.name)
  const list = names.sort().map((n) => ({ n, r: rows.find((x) => x.day === day && samePerson(x.name, n)) as TeamDay | undefined, s: spun(n, day) }))
    .sort((a, b) => Number(!!b.r?.spin) - Number(!!a.r?.spin) || a.n.localeCompare(b.n))
  const earned = list.filter((x) => x.r?.spin)
  const live = day === today
  const waiting = rows.filter((r) => r.spin && r.day < today && !spun(r.name, r.day))
  const ready = live ? [] : earned.filter((x) => !x.s)
  // Shannon spins for anyone: for a spin they earned, or because he thinks they deserve it
  const spinFor = async (name: string) => {
    setErr(''); primeWheelSound(); setSpinning(name)
    try { const r = await spinWheelFor(name, day); setShow({ name, prize: r.prize }) } catch (e: any) { setErr(e?.message || String(e)) }
    setSpinning(null)
  }
  const last = show ? null : spins.find((s) => s.day === day)
  return (
    <section className="hgx bw wb" aria-label="Bonus wheel: who earns a spin">
      <div className="hgx-head">
        <div><p className="hgx-kick">BONUS ROUND · {CALLS_NEED} CALLS + {money0(PREM_NEED)} PREMIUM IN A DAY = ONE SPIN · 1 LIFE APP EVERY WEEK · SHANNON CAN SPIN FOR ANYONE</p><h2 className="hgx-title"><SeasonEmoji e="🎰" /> WHO EARNS A SPIN</h2></div>
        <div className="hgx-head-r">
          <label className="wb-day"><span>Day</span><input type="date" className="fld" value={day} min={WHEEL_FROM} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
          <div className="hgx-score" title="Spins earned and not spun yet, every day so far"><span>WAITING</span><b>{waiting.length}</b></div>
        </div>
      </div>
      <div className="bw-body">
        <Machine />
        <div className="bw-side">
          {last && <p className="bw-won"><b>{last.name.split(' ')[0].toUpperCase()} WON</b><span>{ICON[last.prize]} {last.prize}!</span></p>}
          {!live && <p className="wb-ready">{ready.length ? `🎡 ${ready.length} spin${ready.length === 1 ? '' : 's'} to give for ${mdy(day).slice(0, 5)}` : earned.length ? `Every spin earned on ${mdy(day).slice(0, 5)} is done ✓` : ''}</p>}
          {err && <p className="hgx-msg">{err}</p>}
          <p className="bw-ready"><b>{earned.length ? `${earned.length} ${live ? 'ON TRACK FOR' : 'EARNED'} A SPIN` : live ? 'NO ONE YET TODAY' : 'NO SPINS EARNED'}</b>
            <span>{newRule
              ? (live ? `Today, ${mdy(today)}: ${CALLS_NEED} calls and ${money0(PREM_NEED)} in premium spins tomorrow (unless locked by a missed life app week). You can spin for anyone now.` : `${mdy(day)}: ${CALLS_NEED} calls and ${money0(PREM_NEED)} in premium that day. 🎁 Spin anyway for anyone you think deserves it.`)
              : (live ? `Today, ${mdy(today)}: a life policy sold, or both calls and premium goals reached, spins tomorrow. You can spin for anyone now.` : `${mdy(day)}: a life policy sold, or both calls and premium goals reached that day. 🎁 Spin anyway for anyone you think deserves it.`)}</span></p>
          <ul className="wb-list">{list.map(({ n, r, s }) => (
            <li key={n} className={r?.spin ? 'won' : r?.set || newRule ? 'miss' : 'none'}>
              <b>{n}</b>
              {newRule
                ? <span className="wb-g"><span className={(r?.calls || 0) >= CALLS_NEED ? 'wb-ok' : ''}>📞 {r?.calls || 0}/{CALLS_NEED}</span> · <span className={(r?.premium || 0) >= PREM_NEED ? 'wb-ok' : ''}>💵 {money0(r?.premium || 0)}/{money0(PREM_NEED)}</span>
                  {r?.quest && r.locked && <span className="wb-lock"> · 🔒 reached, but locked (life app week missed)</span>}</span>
                : <span className="wb-g">{r?.life && <span className="wb-life">❤️ Life sold{r.set ? ' · ' : ''}</span>}{r?.set ? <>{r.callGoal != null && <>📞 {r.calls}/{r.callGoal}</>}{r.callGoal != null && r.premGoal != null && ' · '}{r.premGoal != null && <>💵 {money0(r.premium)}/{money0(r.premGoal)}</>}</> : r?.life ? '' : 'No goals set'}</span>}
              <em>{s ? `🎡 Spun: ${ICON[s.prize] || ''} ${s.prize}${s.paid ? ' · paid ✓' : ''}`
                : r?.spin ? <button type="button" className="hgx-btn go wb-spin" disabled={!!spinning} onClick={() => spinFor(n)}>{spinning === n ? 'Pulling…' : `🎰 Pull for ${n.split(' ')[0]}`}</button>
                : <button type="button" className="hgx-btn wb-spin wb-any" disabled={!!spinning} onClick={() => spinFor(n)} title={`Spin for ${n} for ${mdy(day)}, goals or not`}>{spinning === n ? 'Pulling…' : '🎁 Pull anyway'}</button>}</em>
            </li>))}</ul>
          {waiting.length > 0 && <p className="hgx-dim wb-wait">Waiting to spin: {waiting.map((w) => `${w.name.split(' ')[0]} (${mdy(w.day).slice(0, 5)})`).join(', ')}</p>}
        </div>
      </div>
      {show && <WheelShow who={show.name} prize={show.prize} onClose={() => { setShow(null); setTick((n) => n + 1) }} />}
      {day >= RULE_FROM && <LifeAppWeek day={day} today={today} producers={producers} apps={apps} onChange={() => setTick((n) => n + 1)} />}
      <PrizesToPay spins={spins} onChange={() => setTick((n) => n + 1)} />
    </section>
  )
}

/** Shannon's board: every producer's life app for the week of the day picked (Monday to Sunday): done (and when) or
 *  still needed, and who's locked out of new spins for missing last week's. Shannon (or an admin) marks an app done on the
 *  day picked, or takes it back. No cash for the app: it keeps spins unlocked. */
function LifeAppWeek({ day, today, producers, apps, onChange }: { day: string; today: string; producers: string[]; apps: LifeApp[]; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState('')
  const ws = weekOf(day), we = addDays(ws, 6)
  const rows = producers.map((n) => ({ n, w: lifeWeek(n, day > today ? today : day, apps) }))
    .sort((a, b) => Number(!!a.w.done) - Number(!!b.w.done) || Number(b.w.locked) - Number(a.w.locked) || a.n.localeCompare(b.n))
  const done = rows.filter((r) => r.w.done).length
  const act = async (n: string, f: () => Promise<void>) => { setErr(''); setBusy(n); try { await f(); onChange() } catch (e: any) { setErr(e?.message || String(e)) } finally { setBusy(null) } }
  return (
    <div className="hgx-board wb-life-week">
      <div className="hgx-board-h"><p className="hgx-plan-k">❤️ LIFE APP THIS WEEK · {wd(ws).toUpperCase()} – {wd(we).toUpperCase()} · {done}/{rows.length} DONE</p></div>
      <p className="hgx-dim wb-life-rule">Every producer needs 1 completed life app each week (an app done, not an issued policy). Miss it and new spins lock the next week until that week’s app is done. Spins already earned stay.</p>
      {err && <p className="hgx-msg">{err}</p>}
      <ul className="wb-life-list">{rows.map(({ n, w }) => (
        <li key={n} className={w.done ? 'ok' : w.locked ? 'lock' : 'need'}>
          <b>{n}</b>
          <span>{w.done ? `✅ Done · ${wd(w.done.day)}` : '⏳ Still needed'}{!w.done && w.missedLast && <em> · 🔒 missed last week: spins locked</em>}{w.done && w.missedLast && <em> · unlocked {wd(w.done.day)}</em>}</span>
          {w.done ? <button type="button" className="linkbtn" disabled={busy === n} onClick={() => act(n, () => unmarkLifeApp(w.done!.id))}>undo</button>
            : <button type="button" className="hgx-btn go wb-life-btn" disabled={busy === n || day > today} onClick={() => act(n, () => markLifeApp(n, day))}>{busy === n ? 'Saving…' : `✓ Life app done ${mdy(day).slice(0, 5)}`}</button>}
        </li>))}</ul>
    </div>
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
