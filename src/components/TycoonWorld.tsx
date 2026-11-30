// Agency Tycoon's world, painted: your agency's HQ at sunset (the illustration), your ride parked out front (the
// Porsche and the G-Wagon are painted too; the other rides are drawn), and the open-world game HUD on top — your Agency
// Bucks, hustle stars, your agency's name in neon, the office you've bought and your crew and gear. "Take it for a
// spin" drives the car off and back (the jet takes off).
import hq from '../assets/arcade/tycoon-hq.webp'
import porsche from '../assets/arcade/porsche.webp'
import gwagon from '../assets/arcade/gwagon.webp'
import { Ride } from './TycoonScene'

const PAINTED: Record<string, string> = { porsche, gwagon }

export default function TycoonWorld({ name, sign, office, crew, ride, rideName, bucks, stars, drive }: {
  name: string; sign: string; office: string; crew: { icon: string; name: string }[]; ride: string; rideName: string; bucks: string; stars: number; drive: number
}) {
  const img = PAINTED[ride]
  return (
    <div className="tyw" role="img" aria-label={`${name}: your agency at sunset with ${rideName} out front`}>
      <img className="tyw-bg" src={hq} alt="" />
      <div className="tyw-name" style={{ color: sign, borderColor: sign, boxShadow: `0 0 18px ${sign}, inset 0 0 12px ${sign}55` }}>{name || 'My Agency'}<small>{office}</small></div>
      <div className="tyw-money"><b>{bucks}</b><span aria-label={`${stars} of 5 hustle stars`}>{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < stars ? 'on' : ''}>★</i>)}</span></div>
      <div key={'r' + drive} className={'tyw-ride' + (ride === 'jet' ? ' jet' : '') + (img ? ' painted ' + ride : '') + (drive ? ' go' : '')} title={rideName}>
        {img ? <img src={img} alt={rideName} /> : <svg viewBox="-10 -40 200 110"><Ride id={ride} /></svg>}
      </div>
      {crew.length > 0 && <div className="tyw-crew">{crew.map((c, i) => <span key={c.name + i} title={c.name}>{c.icon}</span>)}</div>}
    </div>
  )
}
