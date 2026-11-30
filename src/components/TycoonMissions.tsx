// Agency Tycoon's missions: the crew you hire earn Agency Bucks by running missions. Pick a mission for each person, it
// runs in real time (minutes to hours), and when it's done you collect the payout. Better computers pay more (dual
// monitors ×1.25, the battle station ×1.5, the AI supercomputer ×2), the office manager adds 20% to every payout, and
// the office dog makes every mission 25% faster. Your real missions count too: each day you clear every goal you set (or
// Shannon set for you) pays a $10,000 bonus, counted from the bonus wheel's start (11/30).
import { useEffect, useState } from 'react'

export interface Mission { id: string; who: string[]; name: string; mins: number; pay: number; line: string }
export const MISSIONS: Mission[] = [
  { id: 'bundle', who: ['producer'], name: 'Close an auto + home bundle', mins: 10, pay: 3000, line: 'Two policies, one happy family, one fat commission.' },
  { id: 'commercial', who: ['producer'], name: 'Land a commercial account', mins: 60, pay: 14000, line: 'The taco truck fleet signs on the dotted line.' },
  { id: 'life', who: ['producer'], name: 'Write a life policy', mins: 240, pay: 45000, line: 'Big case, bigger bonus. Bring the good pen.' },
  { id: 'appts', who: ['sdr'], name: 'Book 5 appointments', mins: 5, pay: 1200, line: 'Dials like a machine. Calendar: full.' },
  { id: 'transfers', who: ['sdr'], name: 'Run a live-transfer blitz', mins: 45, pay: 8000, line: 'Hot leads, straight to the producers.' },
  { id: 'save', who: ['csr'], name: 'Save a cancelling client', mins: 15, pay: 2500, line: 'One call, one re-shop, client stays. Hero.' },
  { id: 'renewals', who: ['csr'], name: 'Work the renewal list', mins: 90, pay: 11000, line: '30/60/90 calls done before lunch.' },
  { id: 'books', who: ['manager'], name: 'Reconcile the books', mins: 30, pay: 5000, line: 'Every commission accounted for. Even the weird ones.' },
  { id: 'party', who: ['manager'], name: 'Throw a client appreciation party', mins: 180, pay: 30000, line: 'Tacos, a DJ and 12 referrals by the end of the night.' },
  { id: 'walkies', who: ['dog'], name: 'Greet walk-ins', mins: 20, pay: 1500, line: 'Tail wags convert at 100%.' },
]
export const TECH_X: Record<string, number> = { laptop: 1, dual: 1.25, battle: 1.5, ai: 2 }
export const REAL_BONUS = 10000
export interface Running { mission: string; start: number; end: number; pay: number }

const bucks = (n: number) => '$' + Math.round(n).toLocaleString('en-US')
const left = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(x).padStart(2, '0')}` }

export default function TycoonMissions({ crew, tech, manager, dog, running, realDays, onStart, onCollect }: {
  crew: { id: string; icon: string; name: string }[]; tech: string; manager: boolean; dog: boolean; running: Record<string, Running>
  realDays: { day: string; met: boolean }[]; onStart: (who: string, m: Mission, pay: number, mins: number) => void; onCollect: (who: string) => void
}) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const mult = (TECH_X[tech] || 1) * (manager ? 1.2 : 1), speed = dog ? 0.75 : 1
  const cleared = realDays.filter((d) => d.met)
  return (
    <div className="tym">
      <div className="tym-h"><p className="hgx-plan-k">🎯 MISSIONS · YOUR CREW EARNS BUCKS</p>
        <span>Payouts ×{mult.toFixed(2)}{manager ? ' (manager +20%)' : ''} · {dog ? 'missions 25% faster 🐕' : 'hire the office dog for faster missions'}</span></div>
      <div className="tym-real">
        <b>⭐ REAL MISSIONS</b>
        <span>Clear every goal you set for the day (in real life) and the agency banks {bucks(REAL_BONUS)}. {cleared.length ? `${cleared.length} day${cleared.length === 1 ? '' : 's'} cleared so far: +${bucks(cleared.length * REAL_BONUS)} ✓` : 'None cleared yet: today’s a good day to start.'}</span>
      </div>
      {!crew.length ? <p className="tym-none">Hire your crew in the Staff tab, then send them on missions to earn Agency Bucks.</p> : (
        <div className="tym-grid">{crew.map((p) => {
          const r = running[p.id], m = r && MISSIONS.find((x) => x.id === r.mission), done = !!r && now >= r.end
          return (
            <div key={p.id} className={'tym-card' + (done ? ' done' : r ? ' busy' : '')}>
              <div className="tym-who"><i>{p.icon}</i><b>{p.name}</b>{r && <em>{done ? 'MISSION PASSED' : 'ON A MISSION'}</em>}</div>
              {r && m ? <>
                <p className="tym-m"><b>{m.name}</b><small>{m.line}</small></p>
                <div className="tym-bar"><i style={{ width: (done ? 100 : Math.min(100, ((now - r.start) / (r.end - r.start)) * 100)) + '%' }} /></div>
                {done ? <button type="button" className="hgx-btn go tym-collect" onClick={() => onCollect(p.id)}>💰 Collect {bucks(r.pay)}</button>
                  : <p className="tym-t">⏱ {left(r.end - now)} left · pays {bucks(r.pay)}</p>}
              </> : (
                <div className="tym-pick">{MISSIONS.filter((x) => x.who.includes(p.id)).map((x) => {
                  const pay = Math.round(x.pay * mult), mins = Math.max(1, Math.round(x.mins * speed))
                  return <button key={x.id} type="button" className="tym-opt" onClick={() => onStart(p.id, x, pay, mins)}>
                    <b>{x.name}</b><small>{mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}` : `${mins} min`} · {bucks(pay)}</small></button>
                })}</div>
              )}
            </div>
          )
        })}</div>
      )}
    </div>
  )
}
