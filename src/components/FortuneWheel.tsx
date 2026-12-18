// The Ironwood Wheel of Fortune: the bonus wheel drawn after the agency's own design (a pink-and-navy wheel in a gold
// cabinet lined with light bulbs, the name around the arch, the Ironwood leaves on the hub, a SPIN plate and a stand),
// with no background, so it sits on any screen. Only the wheel turns; the cabinet, the pointer and the hub stay put.
// The bulbs twinkle while it waits, chase around while it spins (`lights="spin"`) and all flash on a win
// (`lights="win"`), when the winning slice (`hit`) blinks too.
import { WHEEL } from '../lib/bonus'

// the slices, clockwise from the top: mostly $5, then $10, lunch, the gift and $25 (the server picks the prize; the
// wheel lands on one of that prize's slices)
const P5 = '$5 cash', P10 = '$10 cash', P25 = '$25 cash', LUNCH = 'Lunch on Shannon', GIFT = 'Surprise gift'
export const FW_SLICES = [P5, P10, P5, GIFT, P5, P25, P5, LUNCH, P10, P5, GIFT, P5, P10, P5, LUNCH, P5, P25, P5, GIFT, P10]
const LABEL: Record<string, string> = { [P5]: '$5 CASH', [P10]: '$10 CASH', [P25]: '$25 CASH', [LUNCH]: 'LUNCH ON SHANNON', [GIFT]: 'SURPRISE GIFT' }
const SEG = 360 / FW_SLICES.length

/** a slice holding `prize` (a random one of them) and the turn that lands it under the pointer after `turns` spins */
export function fwLanding(prize: string, turns = 6) {
  const options = FW_SLICES.map((p, i) => (p === prize ? i : -1)).filter((i) => i >= 0)
  const slice = options.length ? options[Math.floor(Math.random() * options.length)] : Math.max(0, WHEEL.indexOf(prize))
  return { slice, angle: 360 * turns + (360 - (slice * SEG + SEG / 2)) }
}

const NAVY = '#1c2350', PINK = '#f3b1ba', PINK2 = '#f8cbd1', GOLD = '#d8a446', GOLD2 = '#f7dc95'
const CX = 300, CY = 320
const pt = (deg: number, r: number, cx = CX, cy = CY) => { const a = ((deg - 90) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const }
const arch = (r: number, bottom = 604) => `M${CX - r} ${bottom} L${CX - r} ${CY} A${r} ${r} 0 0 1 ${CX + r} ${CY} L${CX + r} ${bottom} Z`

/** the bulbs on the cabinet: over the arch and down both sides */
const CAB_BULBS = (() => {
  const out: [number, number][] = [], R = 246
  for (let i = 0; i <= 14; i++) out.push(pt(-90 + (i * 180) / 14, R) as [number, number])
  for (let k = 1; k <= 4; k++) { out.push([CX - R, CY + k * 66]); out.push([CX + R, CY + k * 66]) }
  return out
})()

export default function FortuneWheel({ angle = 0, spinning = false, idle, lights, hit }: { angle?: number; spinning?: boolean; idle?: boolean; lights?: 'spin' | 'win'; hit?: number }) {
  return (
    <div className={'fw' + (idle ? ' idle' : '') + (lights ? ' lit-' + lights : '')}>
      {/* the cabinet */}
      <svg className="fw-cab" viewBox="0 0 600 660" aria-hidden="true">
        <defs>
          <linearGradient id="fw-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={GOLD2} /><stop offset=".5" stopColor={GOLD} /><stop offset="1" stopColor="#8f6420" /></linearGradient>
          <linearGradient id="fw-pink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={PINK2} /><stop offset="1" stopColor={PINK} /></linearGradient>
          <linearGradient id="fw-navy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b3570" /><stop offset="1" stopColor={NAVY} /></linearGradient>
          <path id="fw-name" d={`M${CX - 205} ${CY} A205 205 0 0 1 ${CX + 205} ${CY}`} />
        </defs>
        {/* the stand */}
        <rect x="70" y="598" width="460" height="22" rx="6" fill="url(#fw-gold)" />
        <rect x="40" y="616" width="520" height="38" rx="10" fill="url(#fw-navy)" stroke="url(#fw-gold)" strokeWidth="4" />
        <rect x="58" y="626" width="40" height="16" rx="4" fill="url(#fw-gold)" opacity=".85" /><rect x="502" y="626" width="40" height="16" rx="4" fill="url(#fw-gold)" opacity=".85" />
        {/* gold edge, navy band with the bulbs, gold line, pink face */}
        <path d={arch(266)} fill="url(#fw-gold)" />
        <path d={arch(260)} fill="url(#fw-navy)" />
        <path d={arch(230)} fill="url(#fw-gold)" />
        <path d={arch(224)} fill="url(#fw-pink)" />
        <text className="fw-name" fontSize="27" fontWeight="900" letterSpacing="2" fill={NAVY} stroke={GOLD} strokeWidth=".8"><textPath href="#fw-name" startOffset="50%" textAnchor="middle">IRONWOOD WHEEL OF FORTUNE</textPath></text>
        {/* the plaques and the SPIN plate under the wheel */}
        <rect x="74" y="548" width="118" height="34" rx="6" fill="url(#fw-navy)" stroke="url(#fw-gold)" strokeWidth="3" />
        <text x="133" y="570" textAnchor="middle" fontSize="12" fontWeight="900" fill={GOLD2} letterSpacing=".5">BONUS ROUND</text>
        <rect x="408" y="548" width="118" height="34" rx="6" fill="url(#fw-navy)" stroke="url(#fw-gold)" strokeWidth="3" />
        <text x="467" y="570" textAnchor="middle" fontSize="12" fontWeight="900" fill={GOLD2} letterSpacing=".5">BONUS PAYOUT</text>
        <rect x="226" y="540" width="148" height="50" rx="10" fill="url(#fw-gold)" />
        <rect x="234" y="547" width="132" height="36" rx="7" fill={PINK2} stroke="#fff" strokeWidth="1.5" />
        <text x="300" y="574" textAnchor="middle" fontSize="25" fontWeight="900" fill={NAVY} letterSpacing="3">SPIN</text>
        {CAB_BULBS.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="10" fill="url(#fw-gold)" /><circle className="fw-bulb" cx={x} cy={y} r="7" style={{ ['--i' as string]: i, ['--n' as string]: CAB_BULBS.length }} /></g>)}
      </svg>
      {/* the wheel: the only part that turns */}
      <svg className="fw-wheel" viewBox="0 0 400 400" aria-hidden="true" style={{ transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 4.6s cubic-bezier(.12,.75,.12,1)' : 'none' }}>
        <circle cx="200" cy="200" r="198" fill="url(#fw-gold)" />
        {FW_SLICES.map((p, i) => {
          const a0 = i * SEG, a1 = a0 + SEG, [x1, y1] = pt(a0, 180, 200, 200), [x2, y2] = pt(a1, 180, 200, 200), mid = a0 + SEG / 2
          const navy = i % 2 === 0, [tx, ty] = pt(mid, 116, 200, 200), long = LABEL[p].length > 9
          return (
            <g key={i} className={hit === i ? 'fw-hit' : undefined}>
              <path d={`M200 200 L${x1} ${y1} A180 180 0 0 1 ${x2} ${y2} Z`} fill={navy ? NAVY : i % 4 === 1 ? PINK : PINK2} stroke={GOLD} strokeWidth="1.5" />
              <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${mid - 90} ${tx} ${ty})`} fontSize={long ? 11 : 16} fontWeight="900" letterSpacing=".5" fill={navy ? GOLD2 : NAVY}>{LABEL[p]}</text>
            </g>
          )
        })}
        {FW_SLICES.map((_, i) => { const [x, y] = pt(i * SEG, 189, 200, 200); return <circle key={'p' + i} cx={x} cy={y} r="3.2" fill="#fff6d8" stroke="#8f6420" strokeWidth="1" /> })}
      </svg>
      {/* the pointer and the hub, still over the turning wheel */}
      <svg className="fw-top" viewBox="0 0 600 660" aria-hidden="true">
        <path d={`M${CX - 20} ${CY - 198} L${CX + 20} ${CY - 198} L${CX} ${CY - 158} Z`} fill="url(#fw-gold)" stroke="#8f6420" strokeWidth="2" />
        <path d={`M${CX - 11} ${CY - 193} L${CX + 11} ${CY - 193} L${CX} ${CY - 172} Z`} fill={PINK2} />
        <circle cx={CX} cy={CY} r="52" fill="url(#fw-gold)" />
        <circle cx={CX} cy={CY} r="45" fill="url(#fw-navy)" />
        {Array.from({ length: 12 }, (_, i) => { const [x, y] = pt(i * 30, 49); return <circle key={i} className="fw-bulb sm" cx={x} cy={y} r="2.6" style={{ ['--i' as string]: i, ['--n' as string]: 12 }} /> })}
        {/* the Ironwood leaves, in gold */}
        <path d={`M${CX - 2} ${CY - 6} C${CX - 20} ${CY - 10} ${CX - 22} ${CY - 26} ${CX - 18} ${CY - 34} C${CX - 6} ${CY - 28} ${CX - 2} ${CY - 18} ${CX - 2} ${CY - 6} Z`} fill={GOLD2} />
        <path d={`M${CX + 2} ${CY - 6} C${CX + 20} ${CY - 10} ${CX + 22} ${CY - 26} ${CX + 18} ${CY - 34} C${CX + 6} ${CY - 28} ${CX + 2} ${CY - 18} ${CX + 2} ${CY - 6} Z`} fill={GOLD} />
        <text x={CX} y={CY + 14} textAnchor="middle" fontSize="13" fontWeight="900" letterSpacing="1.2" fill={GOLD2}>IRONWOOD</text>
      </svg>
    </div>
  )
}
