// The Ironwood Wheel of Fortune: the agency's own wheel picture, cut out of its blue background (no background, so it
// sits on any screen) and split into three layers (src/assets/bonus/wheel, made from the picture): the cabinet, the
// wheel face, which turns (repainted in the picture's navy and pinks with the prize names spelled right), and what stays
// put over it (the gold rim with its bulbs, the pointer and the Ironwood hub). The bulbs light up on top: they twinkle
// while it waits, chase around while it spins (`lights="spin"`) and all flash on a win (`lights="win"`), when the
// winning slice (`hit`) blinks too.
import cab from '../assets/bonus/wheel/cab.webp'
import face from '../assets/bonus/wheel/face.webp'
import top from '../assets/bonus/wheel/top.webp'
import geo from '../assets/bonus/wheel/geo.json'
import bulbs from '../assets/bonus/wheel/bulbs.json'
import { WHEEL } from '../lib/bonus'

// the slices, clockwise from the top (as painted on the face): mostly $5, then $10, the gift, lunch and $25. The server
// picks the prize; the wheel lands on one of that prize's slices.
export const FW_SLICES: string[] = geo.slices
const SEG = 360 / FW_SLICES.length

/** a slice holding `prize` (a random one of them) and the turn that lands it under the pointer after `turns` spins */
export function fwLanding(prize: string, turns = 6) {
  const options = FW_SLICES.map((p, i) => (p === prize ? i : -1)).filter((i) => i >= 0)
  const slice = options.length ? options[Math.floor(Math.random() * options.length)] : Math.max(0, WHEEL.indexOf(prize))
  return { slice, angle: 360 * turns + (360 - slice * SEG) }
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`
const FACE = { left: pct(geo.cx - geo.r, geo.w), top: pct(geo.cy - geo.r, geo.h), width: pct(2 * geo.r, geo.w), height: pct(2 * geo.r, geo.h) }
const COUNT: Record<string, number> = {}
for (const b of bulbs) COUNT[b.k] = (COUNT[b.k] || 0) + 1
/** the winning slice, as a wedge over the face (unit circle, the hub left out) */
function wedge(i: number) {
  const p = (deg: number, r: number) => { const a = (deg * Math.PI) / 180; return `${(r * Math.sin(a)).toFixed(4)} ${(-r * Math.cos(a)).toFixed(4)}` }
  const a0 = i * SEG - SEG / 2, a1 = i * SEG + SEG / 2
  return `M${p(a0, 0.34)} L${p(a0, 1)} A1 1 0 0 1 ${p(a1, 1)} L${p(a1, 0.34)} A0.34 0.34 0 0 0 ${p(a0, 0.34)} Z`
}

export default function FortuneWheel({ angle = 0, spinning = false, idle, lights, hit }: { angle?: number; spinning?: boolean; idle?: boolean; lights?: 'spin' | 'win'; hit?: number }) {
  return (
    <div className={'fw' + (idle ? ' idle' : '') + (lights ? ' lit-' + lights : '')} style={{ aspectRatio: `${geo.w} / ${geo.h}` }} aria-hidden="true">
      <img className="fw-cab" src={cab} alt="" draggable={false} />
      <div className="fw-face" style={{ ...FACE, transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4.6s cubic-bezier(.12,.75,.12,1)' : 'none' }}>
        <img src={face} alt="" draggable={false} />
        {hit != null && <svg viewBox="-1 -1 2 2"><path className="fw-hitp" d={wedge(hit)} /></svg>}
      </div>
      <img className="fw-top" src={top} alt="" draggable={false} />
      <div className="fw-lights">
        {bulbs.map((b, n) => <i key={n} className={'fw-b ' + b.k} style={{ left: b.x + '%', top: b.y + '%', ['--i' as string]: b.i, ['--n' as string]: COUNT[b.k] }} />)}
      </div>
    </div>
  )
}
