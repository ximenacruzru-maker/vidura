// Agency Tycoon's world, painted: your agency's HQ at sunset (the illustration), your ride parked out front (the
// Porsche and the G-Wagon are painted too; the other rides are drawn), and everything you buy shows up in it — your crew
// lined up out front with the computers you gave them, the decor in the window, and the office you've grown into (the
// garage days, a skyline tower behind the storefront for the downtown suite, the helicopter for the penthouse tower).
// The open-world game HUD sits on top — your Agency Bucks, hustle stars and your agency's name in neon — and a banner
// pops up for each purchase ("PURCHASED!", or "NOT ENOUGH BUCKS"). "Take it for a spin" drives the car off and back
// (the jet takes off).
import hq from '../assets/arcade/tycoon-hq.webp'
import porsche from '../assets/arcade/porsche.webp'
import gwagon from '../assets/arcade/gwagon.webp'
import { Ride } from './TycoonScene'

const PAINTED: Record<string, string> = { porsche, gwagon }
/** where each piece of decor sits in the painting (percent of the picture) */
const DECOR_AT: Record<string, { left: string; top: string }> = {
  plant: { left: '44%', top: '68%' }, neon: { left: '59%', top: '57%' }, fish: { left: '58%', top: '73%' }, coffee: { left: '50%', top: '75%' }, trophy: { left: '53%', top: '61%' },
}
/** each hire's name tag */
const TAG: Record<string, string> = { csr: 'CSR', sdr: 'SDR', producer: 'Producer', manager: 'Manager', dog: 'Biscuit' }
const HQ: Record<string, { icon: string; title: string; line: string }> = {
  garage: { icon: '🏚️', title: 'GARAGE DAYS', line: 'This is the dream. Buy the storefront to move in.' },
  strip: { icon: '🏪', title: 'YOUR STOREFRONT', line: 'Open for business.' },
  suite: { icon: '🏢', title: 'DOWNTOWN SUITE', line: 'Glass doors, your name on them.' },
  tower: { icon: '🏙️', title: 'PENTHOUSE TOWER', line: 'Top floor. Helipad. Empire.' },
}
export interface Banner { kind: 'buy' | 'broke' | 'info'; title: string; line: string; icon?: string }

export default function TycoonWorld({ name, sign, office, officeName, staff, tech, decor, ride, rideName, bucks, stars, drive, banner }: {
  name: string; sign: string; office: string; officeName: string; staff: { id: string; icon: string; name: string }[]; tech: { icon: string; name: string }
  decor: { id: string; icon: string; name: string }[]; ride: string; rideName: string; bucks: string; stars: number; drive: number; banner: (Banner & { n: number }) | null
}) {
  const img = PAINTED[ride]
  return (
    <div className={'tyw tyw-' + office} role="img" aria-label={`${name}: your agency (${officeName}) at sunset with ${staff.length} on the crew and ${rideName} out front`}>
      <img className="tyw-bg" src={hq} alt="" />
      {/* the office you've grown into */}
      <div className={'tyw-hq ' + office} aria-hidden="true"><i>{HQ[office]?.icon}</i><span><b>{HQ[office]?.title}</b><small>{HQ[office]?.line}</small></span></div>
      {office === 'tower' && <div className="tyw-heli" aria-hidden="true">🚁</div>}
      {/* the decor, in the window */}
      {decor.map((d) => { const at = DECOR_AT[d.id]; return at ? <span key={d.id} className="tyw-decor" title={d.name} style={{ left: at.left, top: at.top }}>{d.icon}</span> : null })}
      <div className="tyw-name" style={{ color: sign, borderColor: sign, boxShadow: `0 0 18px ${sign}, inset 0 0 12px ${sign}55` }}>{name || 'My Agency'}<small>{officeName}</small></div>
      <div className="tyw-money"><b>{bucks}</b><span aria-label={`${stars} of 5 hustle stars`}>{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < stars ? 'on' : ''}>★</i>)}</span></div>
      {/* your crew, out front, each with the computer you gave them */}
      <div className="tyw-crew">
        <span className="tyw-mate you" title={`You · ${tech.name}`}><i>😎</i><small>You {tech.icon}</small></span>
        {staff.map((p) => <span key={p.id} className="tyw-mate" title={p.name}><i>{p.icon}</i><small>{TAG[p.id] || p.name.split(' ')[0]}{p.id !== 'dog' ? ' ' + tech.icon : ''}</small></span>)}
        {!staff.length && <span className="tyw-hire">Hire your crew in the Staff tab →</span>}
      </div>
      <div key={'r' + drive} className={'tyw-ride' + (ride === 'jet' ? ' jet' : '') + (img ? ' painted ' + ride : '') + (drive ? ' go' : '')} title={rideName}>
        {img ? <img src={img} alt={rideName} /> : <svg viewBox="-10 -40 200 110"><Ride id={ride} /></svg>}
      </div>
      {banner && <div key={banner.n} className={'tyw-banner ' + banner.kind} role="status"><b>{banner.icon ? banner.icon + ' ' : ''}{banner.title}</b><span>{banner.line}</span></div>}
    </div>
  )
}
