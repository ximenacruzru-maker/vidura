// The Ironwood Jackpot slot machine: the agency's own slot machine picture, cut out of its white background, with real
// reels turning in its window (the symbols lifted off the picture's reels) and its lever pulled for real (click it, drag
// it down, tap SPIN or press the space bar). Every pull wins: the reels land three of a kind on the prize the server
// picked: 7 7 7 = $25 cash, diamonds = $10 cash, stars = $5 cash, burgers = lunch on Shannon, gifts = the gift.
import { useEffect, useRef, useState } from 'react'
import cab from '../assets/bonus/slot/cab.webp'
import lever from '../assets/bonus/slot/lever.webp'
import seven from '../assets/bonus/slot/sym-seven.webp'
import diamond from '../assets/bonus/slot/sym-diamond.webp'
import star from '../assets/bonus/slot/sym-star.webp'
import gift from '../assets/bonus/slot/sym-gift.webp'
import burger from '../assets/bonus/slot/sym-burger.webp'
import geo from '../assets/bonus/slot/slot.json'

const SYM = { seven, diamond, star, gift, burger }
type Sym = keyof typeof SYM
export const PRIZE_SYM: Record<string, Sym> = { '$25 cash': 'seven', '$10 cash': 'diamond', '$5 cash': 'star', 'Lunch on Shannon': 'burger', 'Surprise gift': 'gift' }
const ORDER: Sym[] = ['seven', 'star', 'diamond', 'burger', 'star', 'gift', 'seven', 'diamond', 'star', 'burger', 'gift', 'star']
/** seconds from the pull until each reel stops (the last one makes them wait) */
export const JP_STOPS = [2.0, 2.9, 4.3]
export const JP_PULL = 0.55 // the lever's travel before the reels let go

/** a reel's strip: symbols running past, ending on [above, the prize on the payline, below] */
function strip(r: number, target: Sym) {
  const n = 18 + r * 9, i = ORDER.indexOf(target)
  const fill = Array.from({ length: n }, (_, k) => ORDER[(k * 5 + r * 3) % ORDER.length])
  return [...fill, ORDER[(i + ORDER.length - 1) % ORDER.length] === target ? 'star' : ORDER[(i + ORDER.length - 1) % ORDER.length], target, ORDER[(i + 1) % ORDER.length] === target ? 'diamond' : ORDER[(i + 1) % ORDER.length]] as Sym[]
}
const IDLE: Sym[] = ['seven', 'diamond', 'gift']

/** `mode`: idle (a picture), ready (waiting for the pull), spin (the reels turning), win (landed). `onPull` is called once
 *  when someone pulls the lever (or taps SPIN, or presses the space bar) while it's ready. */
export default function JackpotSlot({ mode, prize, onPull }: { mode: 'idle' | 'ready' | 'spin' | 'win'; prize?: string; onPull?: () => void }) {
  const target = (prize && PRIZE_SYM[prize]) || null
  const reels = [0, 1, 2].map((r) => strip(r, target || IDLE[r]))
  const [go, setGo] = useState(mode === 'win' || mode === 'idle')
  const [stopped, setStopped] = useState<number>(mode === 'spin' ? 0 : 3)
  const [pulled, setPulled] = useState(false)
  const dragY = useRef<number | null>(null)
  useEffect(() => {
    if (mode !== 'spin') return
    setStopped(0); setGo(false)
    const f = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true)))
    const ts = JP_STOPS.map((s, i) => window.setTimeout(() => setStopped(i + 1), (s - JP_PULL) * 1000))
    return () => { cancelAnimationFrame(f); ts.forEach(clearTimeout) }
  }, [mode])
  const pull = () => { if (mode !== 'ready' || pulled) return; setPulled(true); onPull?.() }
  useEffect(() => { if (mode === 'ready') setPulled(false) }, [mode])
  useEffect(() => {
    if (mode !== 'ready') return
    const k = (e: KeyboardEvent) => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); pull() } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })
  const L = geo.lever
  return (
    <div className={`jp jp-${mode}` + (pulled || mode === 'spin' ? ' pulling' : '')} style={{ aspectRatio: `${geo.w} / ${geo.h}` }}>
      {geo.reels.map((rl, r) => (
        <div key={r} className={'jp-reel' + (mode === 'spin' && stopped <= r ? ' blur' : '')} style={{ left: rl.l + '%', width: rl.w + '%', top: geo.ry + '%', height: geo.rh + '%' }}>
          <div className="jp-strip" style={{
            height: `${(reels[r].length / 3) * 100}%`,
            transform: `translateY(${go ? -((reels[r].length - 3) / reels[r].length) * 100 : 0}%)`,
            transition: mode === 'spin' && go ? `transform ${JP_STOPS[r] - JP_PULL}s cubic-bezier(.3,.05,.22,1.04)` : 'none',
          }}>
            {reels[r].map((s, i) => <span key={i} className="jp-cell" style={{ height: `${100 / reels[r].length}%` }}><img src={SYM[s]} alt="" draggable={false} /></span>)}
          </div>
          <i className="jp-shade" />
        </div>
      ))}
      <img className="jp-cab" src={cab} alt="" draggable={false} />
      <span className="jp-payline" style={{ left: geo.reels[0].l - 1 + '%', width: geo.reels[2].l + geo.reels[2].w - geo.reels[0].l + 2 + '%', top: geo.ry + geo.rh / 3 + '%', height: geo.rh / 3 + '%' }} />
      <div className="jp-lights">{geo.bulbs.map((b, i) => <i key={i} style={{ left: b.x + '%', top: b.y + '%', ['--i' as string]: i, ['--n' as string]: geo.bulbs.length }} />)}</div>
      <button type="button" className="jp-lever" aria-label="Pull the lever" disabled={mode !== 'ready'}
        style={{ left: L.l + '%', top: L.t + '%', width: L.w + '%', height: L.h + '%' }}
        onClick={pull}
        onPointerDown={(e) => { dragY.current = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId) }}
        onPointerMove={(e) => { if (dragY.current != null && e.clientY - dragY.current > 25) { dragY.current = null; pull() } }}
        onPointerUp={() => { dragY.current = null }}>
        <img src={lever} alt="" draggable={false} />
      </button>
      <button type="button" className="jp-btn" aria-label="Spin" disabled={mode !== 'ready'} onClick={pull}
        style={{ left: geo.spin.l + '%', top: geo.spin.t + '%', width: geo.spin.w + '%', height: geo.spin.h + '%' }} />
      {mode === 'ready' && !pulled && <span className="jp-hint" style={{ left: L.l + L.w / 2 + '%', top: L.t - 4 + '%' }}>PULL!</span>}
    </div>
  )
}
