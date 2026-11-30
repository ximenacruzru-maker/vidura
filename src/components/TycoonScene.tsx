// Agency Tycoon's world, drawn: a sunset city street with palm trees and a skyline, your agency's building (it grows
// with the office you've bought: a garage, a strip-mall storefront, a downtown glass building, a penthouse tower with a
// helipad), the neon sign with your agency's name, your team at their desks behind the windows (their computers
// upgrade with yours), the decor, and your ride at the curb — which drives off (or takes off) when you take it for a
// spin. An open-world game HUD sits on top: your Agency Bucks, hustle stars and the radar. Pure SVG, no images.
import type { ReactNode } from 'react'

const SKIN = ['#f1c27d', '#c68642', '#8d5524', '#e0ac69', '#ffdbac']
const SHIRT = ['#2f5bff', '#14e6c8', '#ff7a45', '#9b5cff', '#39c86a', '#e8202a']

/** a person at a desk with their computer (the tech you own) */
function Desk({ x, y, w, i, tech, label, dog }: { x: number; y: number; w: number; i: number; tech: string; label: string; dog?: boolean }) {
  const s = Math.min(1, w / 70)
  if (dog) return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <ellipse cx="34" cy="44" rx="20" ry="9" fill="#c8893f" /><circle cx="52" cy="34" r="9" fill="#c8893f" /><path d="M57 28l6-6v10z" fill="#8a5a24" />
      <circle cx="55" cy="33" r="1.6" fill="#111" /><path d="M14 42q-8-6-6-12" stroke="#c8893f" strokeWidth="4" fill="none" strokeLinecap="round" className="tyc-wag" />
      <text x="34" y="64" textAnchor="middle" className="tyc-lbl">{label}</text>
    </g>
  )
  const mon = (mx: number, glow: string, key: number) => <g key={key}><rect x={mx} y="14" width="18" height="13" rx="1.5" fill="#0b1020" stroke="#334" /><rect x={mx + 2} y="16" width="14" height="9" fill={glow} className="tyc-screen" /><rect x={mx + 7} y="27" width="4" height="4" fill="#334" /></g>
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      {/* the person, behind the desk */}
      <circle cx="35" cy="10" r="7" fill={SKIN[i % SKIN.length]} />
      <path d="M22 30q0-12 13-12t13 12z" fill={SHIRT[i % SHIRT.length]} />
      {i === 0 && <rect x="29" y="7" width="12" height="3" rx="1" fill="#111" />}{/* you: sunglasses */}
      {/* the desk */}
      <rect x="4" y="31" width="62" height="5" rx="1.5" fill="#7a5230" /><rect x="8" y="36" width="4" height="14" fill="#5a3a20" /><rect x="58" y="36" width="4" height="14" fill="#5a3a20" />
      {/* the computer */}
      {tech === 'laptop' && <g><path d="M24 31l3-9h16l3 9z" fill="#9aa" /><rect x="27" y="22" width="16" height="0.1" /></g>}
      {tech === 'dual' && [mon(16, '#5aa0ff', 1), mon(36, '#5aa0ff', 2)]}
      {tech === 'battle' && <g>{[mon(4, '#ff3ea5', 1), mon(26, '#14e6c8', 2), mon(48, '#ffd23f', 3)]}<rect x="4" y="29" width="62" height="2" fill="#ff3ea5" className="tyc-rgb" /></g>}
      {tech === 'ai' && <g>{[mon(14, '#39ff88', 1), mon(36, '#39ff88', 2)]}<rect x="58" y="10" width="10" height="21" rx="1" fill="#111" stroke="#39ff88" /><circle cx="63" cy="15" r="1.4" fill="#39ff88" className="tyc-blink" /><circle cx="63" cy="20" r="1.4" fill="#14e6c8" className="tyc-blink" /></g>}
      <text x="35" y="62" textAnchor="middle" className="tyc-lbl">{label}</text>
    </g>
  )
}

/** the decor in the window */
function Decor({ id, x, y }: { id: string; x: number; y: number }) {
  const g: Record<string, ReactNode> = {
    plant: <g><path d="M8 40h16l-3 12H11z" fill="#b5651d" /><path d="M16 40c-10-6-12-16-6-22 2 8 6 10 6 22zM16 40c10-6 12-16 6-22-2 8-6 10-6 22zM16 40c0-12 0-18 0-24" fill="#2e9e4f" stroke="#1e7a3a" /></g>,
    neon: <g><rect x="0" y="6" width="44" height="18" rx="4" fill="#120617" stroke="#ff3ea5" strokeWidth="2" className="tyc-neon" /><text x="22" y="20" textAnchor="middle" fill="#ff7ad9" fontSize="11" fontWeight="900" className="tyc-neon">OPEN</text></g>,
    fish: <g><rect x="0" y="18" width="46" height="30" rx="3" fill="#1a6fd1" stroke="#9fd3ff" opacity=".9" /><path d="M10 30l8 4-8 4z M30 36l7 3-7 3z" fill="#ff8c1a" className="tyc-fish" /><circle cx="22" cy="26" r="1.5" fill="#cfefff" /><circle cx="36" cy="24" r="1" fill="#cfefff" /></g>,
    coffee: <g><rect x="0" y="30" width="40" height="20" fill="#3b2a20" /><rect x="6" y="14" width="16" height="16" fill="#888" /><rect x="26" y="22" width="9" height="8" rx="1" fill="#fff" /><path d="M29 20q2-4 0-7M32 20q2-4 0-7" stroke="#ddd" fill="none" className="tyc-steam" /></g>,
    trophy: <g><path d="M10 14h20v8a10 10 0 0 1-20 0z" fill="#ffd23f" stroke="#c99a10" /><rect x="17" y="31" width="6" height="7" fill="#c99a10" /><rect x="11" y="38" width="18" height="5" fill="#7a5a10" /><path d="M10 16H5q0 8 6 9M30 16h5q0 8-6 9" stroke="#ffd23f" fill="none" strokeWidth="2" /></g>,
  }
  return <g transform={`translate(${x},${y})`}>{g[id]}</g>
}

/** the cars (and the jet), drawn facing right */
export function Ride({ id }: { id: string }) {
  const wheel = (cx: number) => <g><circle cx={cx} cy="46" r="12" fill="#111" /><circle cx={cx} cy="46" r="6" fill="#bbb" /><circle cx={cx} cy="46" r="2" fill="#444" /></g>
  if (id === 'jet') return (
    <g><path d="M0 26q40-14 150-10q22 2 26 10q-4 8-26 10q-110 4-150-10z" fill="#f4f6fb" stroke="#9aa" /><path d="M60 20l30-30h14l-18 30zM60 32l30 30h14l-18-30zM6 24l-6-18h10l14 18z" fill="#d7dbe6" stroke="#9aa" />
      {[0, 1, 2, 3, 4, 5].map((n) => <circle key={n} cx={70 + n * 13} cy="22" r="3" fill="#5aa0ff" />)}<path d="M150 18q14 2 20 8h-20z" fill="#5aa0ff" /><text x="40" y="34" fontSize="8" fontWeight="900" fill="#2f5bff">AGENCY ONE</text></g>
  )
  const body: Record<string, ReactNode> = {
    sedan: <g><path d="M4 42q0-12 16-14l26-2 20-16h44l22 16 14 3q6 3 4 13v4H4z" fill="#c9b48a" stroke="#8a7a58" /><path d="M70 14h40l16 13H58z" fill="#9fc6e8" /><rect x="88" y="14" width="3" height="13" fill="#8a7a58" /></g>,
    gwagon: <g><path d="M4 46V22l14-2 10-18h96l4 18 16 2v26z" fill="#15161a" stroke="#444" /><path d="M32 6h40v14H28zM78 6h42l2 14H78z" fill="#7fa8c8" /><circle cx="2" cy="32" r="9" fill="#222" stroke="#555" /><rect x="128" y="26" width="16" height="4" fill="#ddd" /></g>,
    porsche: <g><path d="M2 44q2-14 28-18 26-20 60-20 28 2 46 20 14 4 14 14v6H2z" fill="#e8202a" stroke="#9e1018" /><path d="M54 12q20-5 38-2l18 16H46z" fill="#9fd0f0" /><rect x="138" y="30" width="10" height="3" fill="#ffe08a" /></g>,
    lambo: <g><path d="M2 44l4-12 54-14q20-8 40-6l48 18 2 14z" fill="#ffcf1a" stroke="#b8920a" /><path d="M62 20l34-6 24 12z" fill="#2a2a2a" /><path d="M20 38h40M80 38h40" stroke="#b8920a" /><rect x="140" y="32" width="8" height="3" fill="#fff" /></g>,
  }
  return <g><ellipse cx="78" cy="58" rx="80" ry="7" fill="#000" opacity=".45" filter="url(#tyc-soft)" />{body[id] || body.sedan}<path d="M10 30 Q75 18 146 30 L146 34 Q75 24 10 36z" fill="url(#tyc-shine)" opacity=".7" />
    <circle cx="150" cy="34" r="12" fill="#fff3b0" opacity=".35" filter="url(#tyc-soft)" />{wheel(36)}{wheel(120)}</g>
}

/** the building for each office tier, with the window the team works behind (wx, wy, ww, wh) */
function building(office: string) {
  if (office === 'strip') return { x: 330, w: 300, top: 238, win: { x: 350, y: 270, w: 260, h: 64 }, sign: 196 }
  if (office === 'suite') return { x: 360, w: 240, top: 110, win: { x: 372, y: 262, w: 216, h: 72 }, sign: 124 }
  if (office === 'tower') return { x: 380, w: 200, top: 26, win: { x: 388, y: 264, w: 184, h: 70 }, sign: 44 }
  return { x: 380, w: 200, top: 250, win: { x: 396, y: 282, w: 168, h: 52 }, sign: 160 }
}

export default function TycoonScene({ name, sign, office, staff, tech, decor, ride, bucks, stars, drive }: {
  name: string; sign: string; office: string; staff: { id: string; name: string }[]; tech: string; decor: string[]; ride: string; bucks: string; stars: number; drive: number
}) {
  const b = building(office), G = 340
  const people = [{ id: 'you', name: 'You' }, ...staff]
  const slot = b.win.w / Math.max(3, people.length + (decor.length ? 1 : 0))
  const floors = office === 'tower' ? 16 : office === 'suite' ? 7 : 0
  return (
    <svg className="tyc-svg" viewBox="0 0 960 420" role="img" aria-label={`${name}: your agency's ${office} with ${people.length} people at their desks and your ride out front`}>
      <defs>
        <linearGradient id="tyc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b0b3a" /><stop offset=".45" stopColor="#6b1f6e" /><stop offset=".75" stopColor="#ff4f7b" /><stop offset="1" stopColor="#ffb347" /></linearGradient>
        <linearGradient id="tyc-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe36e" /><stop offset="1" stopColor="#ff4f9a" /></linearGradient>
        <linearGradient id="tyc-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5d8cff" /><stop offset="1" stopColor="#1b2f7a" /></linearGradient>
        <filter id="tyc-glow"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        <linearGradient id="tyc-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff8fb1" stopOpacity="0" /><stop offset="1" stopColor="#ffb3a1" stopOpacity=".55" /></linearGradient>
        <linearGradient id="tyc-road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a3346" /><stop offset="1" stopColor="#15121c" /></linearGradient>
        <linearGradient id="tyc-shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <radialGradient id="tyc-lamp"><stop offset="0" stopColor="#fff3b0" stopOpacity=".95" /><stop offset="1" stopColor="#ffb347" stopOpacity="0" /></radialGradient>
        <filter id="tyc-soft"><feGaussianBlur stdDeviation="4" /></filter>
        <clipPath id="tyc-win"><rect x={b.win.x} y={b.win.y} width={b.win.w} height={b.win.h} rx="3" /></clipPath>
      </defs>
      {/* sky, sun, stars, skyline */}
      <rect width="960" height="420" fill="url(#tyc-sky)" />
      {[[60, 40], [140, 90], [240, 30], [700, 50], [820, 30], [900, 100], [520, 20]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#fff" className="tyc-star" style={{ animationDelay: `${i * .4}s` }} />)}
      <g transform="translate(780,230)"><circle r="80" fill="url(#tyc-sun)" />{[18, 34, 48, 60].map((y, i) => <rect key={i} x="-90" y={y - 8} width="180" height={3 + i} fill="#ff4f7b" opacity=".9" />)}</g>
      <path d="M0 300 L0 250 L40 250 L40 220 L70 220 L70 260 L110 260 L110 200 L150 200 L150 240 L190 240 L190 210 L230 210 L230 270 L270 270 L270 230 L300 230 L300 300 Z" fill="#2a0f45" opacity=".85" />
      <path d="M660 300 L660 240 L700 240 L700 205 L730 205 L730 250 L770 250 L770 190 L800 190 L800 230 L840 230 L840 215 L880 215 L880 255 L920 255 L920 225 L960 225 L960 300 Z" fill="#2a0f45" opacity=".85" />
      <rect x="0" y="200" width="960" height="140" fill="url(#tyc-haze)" />
      {/* palm trees */}
      {[[120, 1], [262, .8], [690, .9], [890, 1.1]].map(([x, s], i) => (
        <g key={i} transform={`translate(${x},${G}) scale(${s})`} className="tyc-palm" style={{ animationDelay: `${i * .7}s` }}>
          <path d="M0 0 Q6 -60 -4 -120" stroke="#3b1a12" strokeWidth="7" fill="none" />
          {[-60, -25, 15, 50, 85, 125].map((a, k) => <path key={k} d="M-4 -120 q30 -10 52 12 q-26 -4 -52 -12z" fill="#123d2a" transform={`rotate(${a} -4 -120)`} />)}
        </g>
      ))}
      {/* the building: its shadow, the side and the roof (depth), then the front */}
      <ellipse cx={b.x + b.w / 2 + 30} cy={G + 4} rx={b.w / 2 + 50} ry="10" fill="#000" opacity=".35" filter="url(#tyc-soft)" />
      <path d={`M${b.x + b.w} ${b.top} l26 -14 V${G - 14} l-26 14z`} fill={office === 'suite' || office === 'tower' ? '#13235e' : office === 'strip' ? '#b9a88c' : '#9a7a58'} />
      {office !== 'garage' && <path d={`M${b.x} ${b.top} l26 -14 h${b.w} l-26 14z`} fill={office === 'suite' || office === 'tower' ? '#7fa2ff' : '#d8c8ac'} />}
      <g>
        {office === 'garage' && <g>
          <rect x={b.x} y={b.top} width={b.w} height={G - b.top} fill="#c9a27a" stroke="#7a5a3a" />
          <path d={`M${b.x - 14} ${b.top} L${b.x + b.w / 2} ${b.top - 54} L${b.x + b.w + 14} ${b.top}z`} fill="#7a2f22" />
          <rect x={b.win.x - 6} y={b.win.y - 6} width={b.win.w + 12} height={b.win.h + 6} fill="#5a4030" />
        </g>}
        {office === 'strip' && <g>
          <rect x={b.x} y={b.top} width={b.w} height={G - b.top} fill="#e8d9c0" stroke="#9a8a70" />
          {Array.from({ length: 12 }, (_, i) => <rect key={i} x={b.x + i * (b.w / 12)} y={b.top + 16} width={b.w / 12} height="14" fill={i % 2 ? '#fff' : '#e8202a'} />)}
          <path d={`M${b.x - 6} ${b.top + 30} h${b.w + 12} l-8 8 h${-b.w + 4}z`} fill="#b81a22" />
          <rect x={b.x + b.w - 40} y={b.top + 40} width="26" height={G - b.top - 40} fill="#5a4030" />
        </g>}
        {(office === 'suite' || office === 'tower') && <g>
          <rect x={b.x} y={b.top} width={b.w} height={G - b.top} fill="url(#tyc-glass)" stroke="#9fc0ff" />
          {Array.from({ length: floors }, (_, f) => Array.from({ length: office === 'tower' ? 6 : 7 }, (_, c) => {
            const cols = office === 'tower' ? 6 : 7, cw = (b.w - 16) / cols, fh = (b.win.y - 14 - (b.top + 26)) / floors
            return <rect key={f + '-' + c} x={b.x + 8 + c * cw + 2} y={b.top + 26 + f * fh + 2} width={cw - 4} height={fh - 4} fill={(f * 7 + c * 3) % 5 === 0 ? '#ffe9a0' : '#3a5cc8'} opacity=".9" className={(f + c) % 7 === 0 ? 'tyc-lit' : undefined} />
          }))}
          {office === 'tower' && <g><rect x={b.x + b.w / 2 - 3} y={b.top - 30} width="6" height="30" fill="#ccd" /><circle cx={b.x + b.w / 2} cy={b.top - 32} r="3" fill="#ff3b3b" className="tyc-blink" />
            <ellipse cx={b.x + 40} cy={b.top} rx="26" ry="5" fill="#334" /><text x={b.x + 40} y={b.top + 3} textAnchor="middle" fontSize="9" fontWeight="900" fill="#ffd23f">H</text></g>}
        </g>}
        {/* the window, with the team inside */}
        <rect x={b.win.x} y={b.win.y} width={b.win.w} height={b.win.h} rx="3" fill="#ffefc4" stroke="#333" strokeWidth="2" />
        <g clipPath="url(#tyc-win)">
          <rect x={b.win.x} y={b.win.y} width={b.win.w} height={b.win.h} fill="#f6e6c0" />
          {people.map((p, i) => <Desk key={p.id} x={b.win.x + 4 + i * slot} y={b.win.y + b.win.h - 54} w={slot} i={i} tech={tech} label={p.name} dog={p.id === 'dog'} />)}
          {decor.map((d, i) => <Decor key={d} id={d} x={b.win.x + b.win.w - 52 - (i % 2) * 48} y={b.win.y + (i < 2 ? 2 : b.win.h - 54)} />)}
          <rect x={b.win.x} y={b.win.y} width={b.win.w} height={b.win.h} fill="url(#tyc-glass)" opacity=".12" />
        </g>
        {/* the neon sign (on posts above the low buildings) */}
        {(office === 'garage' || office === 'strip') && <g fill="#444"><rect x={b.x + b.w / 2 - 110} y={b.sign + 30} width="5" height={b.top - b.sign - 30 + (office === 'garage' ? -40 : 0)} /><rect x={b.x + b.w / 2 + 105} y={b.sign + 30} width="5" height={b.top - b.sign - 30 + (office === 'garage' ? -40 : 0)} /></g>}
        <g filter="url(#tyc-glow)">
          <rect x={b.x + b.w / 2 - 150} y={b.sign} width="300" height="30" rx="6" fill="#0a0612" stroke={sign} strokeWidth="3" className="tyc-neon" />
          <text x={b.x + b.w / 2} y={b.sign + 21} textAnchor="middle" fill={sign} fontSize="17" fontWeight="900" textLength={name.length > 22 ? 280 : undefined} lengthAdjust="spacingAndGlyphs" className="tyc-neon tyc-signtxt">{name || 'My Agency'}</text>
        </g>
      </g>
      {/* sidewalk, road */}
      <rect x="0" y={G} width="960" height="14" fill="#8a8aa0" />
      <rect x="0" y={G + 14} width="960" height="66" fill="url(#tyc-road)" />
      <rect x="700" y={G + 16} width="160" height="62" fill="#ff7a8a" opacity=".06" filter="url(#tyc-soft)" />
      <rect x="0" y={G + 12} width="960" height="3" fill="#c9c9d6" />
      {[300, 650].map((x) => <g key={x}><rect x={x} y={G - 120} width="5" height="120" fill="#2a2a35" /><path d={`M${x + 2} ${G - 120} q0 -8 18 -8`} stroke="#2a2a35" strokeWidth="5" fill="none" /><circle cx={x + 22} cy={G - 126} r="34" fill="url(#tyc-lamp)" className="tyc-lamp" /><rect x={x + 14} y={G - 130} width="14" height="5" rx="2" fill="#fff6c8" /></g>)}
      <g className={drive ? 'tyc-lanes go' : 'tyc-lanes'} key={'l' + drive}>{Array.from({ length: 20 }, (_, i) => <rect key={i} x={i * 60} y={G + 45} width="32" height="4" fill="#ffd23f" />)}</g>
      {/* the ride */}
      {ride === 'jet'
        ? <g key={'j' + drive} className={'tyc-ride jet' + (drive ? ' go' : '')}><g transform={`translate(640,${G - 60}) scale(.8)`}><Ride id="jet" /></g></g>
        : <g key={'c' + drive} className={'tyc-ride' + (drive ? ' go' : '')}><g transform={`translate(660,${G - 6})`}><Ride id={ride} /></g></g>}
      {/* the HUD: money, hustle stars, radar */}
      <g className="tyc-hudtxt">
        <text x="940" y="40" textAnchor="end" className="tyc-money">{bucks}</text>
        <g transform="translate(940,52)">{Array.from({ length: 5 }, (_, i) => <text key={i} x={-i * 22} y="20" textAnchor="end" className={'tyc-star5' + (4 - i < stars ? ' on' : '')}>★</text>)}</g>
      </g>
      <g transform="translate(58,362)"><circle r="44" fill="#0b1020" opacity=".85" stroke="#fff" strokeWidth="3" /><path d="M-30 10h60M-10 -30v60M5 -25l20 40" stroke="#4a5a7a" strokeWidth="5" />
        <circle r="5" fill="#ffd23f" className="tyc-blink" /><circle cx="18" cy="-14" r="4" fill="#39ff88" /><text y="-28" textAnchor="middle" fontSize="8" fill="#fff" fontWeight="900">N</text></g>
    </svg>
  )
}
