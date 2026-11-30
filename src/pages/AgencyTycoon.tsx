// Agency Tycoon: the career-mode payoff. You're the agency owner now — spend the Agency Bucks you earn (a $25,000
// signing bonus, every dollar of premium you write this year and $50 a call; the owner plays with the whole agency's premium) to build your agency:
// the office, the staff, their computers, the decor and your ride, then take it for a spin. It's a game: no real money,
// nothing changes in Declara, and what you buy is saved to your login (the declara_tycoon_v1 item, kept in the
// database like the other declara_ items).
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth'
import { PageHead } from '../components/ui'
import TycoonWorld, { type Banner } from '../components/TycoonWorld'
import TycoonMissions, { REAL_BONUS, type Mission, type Running } from '../components/TycoonMissions'
import DriveMode from '../components/DriveMode'
import { goalDays, WHEEL_FROM } from '../lib/bonus'
import { levelOf, loadPlayer, rankOf } from '../components/ArcadeHud'
import { todayPacific } from '../lib/format'
import { actuals, samePerson } from '../lib/goals'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/useAsync'

type Cat = 'office' | 'staff' | 'tech' | 'decor' | 'ride'
interface Item { id: string; cat: Cat; name: string; icon: string; price: number; line: string }
const SHOP: Item[] = [
  { id: 'garage', cat: 'office', name: 'Garage startup', icon: '🏚️', price: 0, line: 'Every empire starts in a garage. Mind the lawnmower.' },
  { id: 'strip', cat: 'office', name: 'Strip-mall storefront', icon: '🏪', price: 15000, line: 'Between the nail salon and the taco shop. Prime foot traffic.' },
  { id: 'suite', cat: 'office', name: 'Downtown suite', icon: '🏢', price: 60000, line: 'Glass doors, your name on them, and a lobby that smells like success.' },
  { id: 'tower', cat: 'office', name: 'Penthouse tower', icon: '🏙️', price: 200000, line: 'Top floor. Helipad. Clients take selfies in the lobby.' },
  { id: 'csr', cat: 'staff', name: 'Customer service rep', icon: '👩‍💼', price: 10000, line: 'Answers on the first ring and remembers every client’s dog’s name.' },
  { id: 'sdr', cat: 'staff', name: 'SDR', icon: '🧑‍💻', price: 12000, line: 'Books appointments like it’s an Olympic sport.' },
  { id: 'producer', cat: 'staff', name: 'Producer', icon: '🕴️', price: 20000, line: 'Closes auto + home before the coffee cools.' },
  { id: 'manager', cat: 'staff', name: 'Office manager', icon: '👨‍💼', price: 25000, line: 'Knows where every file is. Feared by printers everywhere.' },
  { id: 'dog', cat: 'staff', name: 'Office dog', icon: '🐕', price: 5000, line: 'Chief Morale Officer. Paid in treats.' },
  { id: 'laptop', cat: 'tech', name: 'Hand-me-down laptop', icon: '💻', price: 0, line: 'The F key sticks. You make it work.' },
  { id: 'dual', cat: 'tech', name: 'Dual monitors', icon: '🖥️', price: 3000, line: 'AgencyZoom on one screen, Declara on the other.' },
  { id: 'battle', cat: 'tech', name: 'Triple-screen battle station', icon: '🎛️', price: 9000, line: 'RGB lights. Quotes go 40% faster (unverified).' },
  { id: 'ai', cat: 'tech', name: 'AI quoting supercomputer', icon: '🤖', price: 30000, line: 'Hums quietly. Writes the follow-up emails.' },
  { id: 'plant', cat: 'decor', name: 'Office plant', icon: '🪴', price: 500, line: 'Named Gary. Thriving.' },
  { id: 'neon', cat: 'decor', name: 'Neon OPEN sign', icon: '🔆', price: 2000, line: 'Visible from the freeway.' },
  { id: 'fish', cat: 'decor', name: 'Aquarium', icon: '🐠', price: 6000, line: 'The fish are fully insured.' },
  { id: 'coffee', cat: 'decor', name: 'Espresso bar', icon: '☕', price: 8000, line: 'Lattes for every client who bundles.' },
  { id: 'trophy', cat: 'decor', name: 'Trophy wall', icon: '🏆', price: 15000, line: 'Top producer, three years running.' },
  { id: 'sedan', cat: 'ride', name: 'Trusty sedan', icon: '🚗', price: 0, line: '180,000 miles and still starts every morning.' },
  { id: 'gwagon', cat: 'ride', name: 'Mercedes G-Wagon', icon: '🚙', price: 80000, line: 'Parks across two spaces. Nobody says a word.' },
  { id: 'porsche', cat: 'ride', name: 'Porsche 911', icon: '🏎️', price: 120000, line: 'Zero to quote in 3.2 seconds.' },
  { id: 'lambo', cat: 'ride', name: 'Lamborghini', icon: '🏁', price: 250000, line: 'Doors go up. Premium goes up.' },
  { id: 'jet', cat: 'ride', name: 'Private jet', icon: '🛩️', price: 900000, line: 'Client meetings in Cabo. Wheels up.' },
]
const CATS: { k: Cat; t: string; i: string }[] = [{ k: 'office', t: 'Office', i: '🏢' }, { k: 'staff', t: 'Staff', i: '👥' }, { k: 'tech', t: 'Computers', i: '💻' }, { k: 'decor', t: 'Decor', i: '✨' }, { k: 'ride', t: 'Rides', i: '🏎️' }]
const ONE: Cat[] = ['office', 'tech', 'ride'] // pick one to use (you can own several)
interface Save { owned: string[]; use: Partial<Record<Cat, string>>; name: string; sign: string; missions?: Record<string, Running>; mbucks?: number }
const KEY = 'declara_tycoon_v1'
/** everyone starts with a signing bonus, so the game works from day one (even for someone who doesn't write premium) */
const SIGNING = 25000, PER_CALL = 50
const SIGNS = ['#ffd23f', '#14e6c8', '#2f5bff', '#ff7a45', '#39ff88', '#ff5c7a']
const bucks = (n: number) => '$' + Math.round(n).toLocaleString('en-US')

function load(agency: string): Save {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Array.isArray(s.owned)) return s } catch { /* fresh */ }
  return { owned: ['garage', 'laptop', 'sedan'], use: { office: 'garage', tech: 'laptop', ride: 'sedan' }, name: agency + ' Empire', sign: SIGNS[0] }
}

export default function AgencyTycoon() {
  const { me } = useAuth()
  const owner = me?.role === 'owner'
  const name = me?.producer_name || me?.display_name || ''
  const today = todayPacific()
  const agency = (me?.agency?.name || 'My Agency').replace(/\s+(Insurance\s+)?Agency$/i, '')
  const [s, setS] = useState<Save>(() => load(agency))
  const [cat, setCat] = useState<Cat>('office')
  const [drive, setDrive] = useState(0)
  const [driving, setDriving] = useState(false)
  const [banner, setBanner] = useState<(Banner & { n: number }) | null>(null)
  const say = (b: Banner) => setBanner({ ...b, n: Date.now() })
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(null), 3800); return () => clearTimeout(t) }, [banner])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ } }, [s])
  // Agency Bucks: a $25,000 signing bonus, plus every dollar of premium written this year and $50 for every call made this
  // year (the owner: the whole agency's premium); the level and rank as in the HUD
  const d = useAsync(async () => {
    const from = today.slice(0, 4) + '-01-01'
    const { data } = await supabase.from('policies_sold').select('producer, premium').gte('sale_date', from).lte('sale_date', today).limit(20000)
    const rows = ((data || []) as { producer: string | null; premium: number | string | null }[]).filter((r) => owner || samePerson(r.producer, name))
    const calls = owner ? 0 : await actuals(name, from, today).then((a) => a.calls).catch(() => 0)
    const earned = SIGNING + rows.reduce((t, r) => t + (Number(r.premium) || 0), 0) + calls * PER_CALL
    // real missions: each day every goal was cleared (from the bonus wheel's start)
    const realDays = owner ? [] : await goalDays(name, WHEEL_FROM, today).catch(() => [])
    // the level is the same as the HUD's (this folio's calls and premium)
    const p = await loadPlayer(name, owner, today).catch(() => null)
    return { earned, xp: p?.xp || 0, stars: p?.stars ?? 0, realDays }
  }, [name, owner, today])
  const spent = useMemo(() => s.owned.reduce((t, id) => t + (SHOP.find((i) => i.id === id)?.price || 0), 0), [s.owned])
  // what the crew's missions have brought in, and the real-mission bonuses
  const real = (d.data?.realDays || []).filter((x) => x.met).length * REAL_BONUS
  const earned = (d.data?.earned || 0) + (s.mbucks || 0) + real, left = earned - spent
  const { lv } = levelOf(d.data?.xp || 0)
  const use = (c: Cat) => SHOP.find((i) => i.id === s.use[c]) || SHOP.find((i) => i.cat === c && i.price === 0)!
  const office = use('office'), tech = use('tech'), ride = use('ride')
  const staff = SHOP.filter((i) => i.cat === 'staff' && s.owned.includes(i.id)), decor = SHOP.filter((i) => i.cat === 'decor' && s.owned.includes(i.id))

  const buy = (it: Item) => {
    if (!d.data) { say({ kind: 'info', title: 'LOADING…', line: 'Counting your Agency Bucks. One second.' }); return }
    if (s.owned.includes(it.id)) {
      if (ONE.includes(it.cat)) { setS({ ...s, use: { ...s.use, [it.cat]: it.id } }); say({ kind: 'info', icon: it.icon, title: 'NOW USING', line: `${it.name}. ${it.line}` }) }
      else say({ kind: 'info', icon: it.icon, title: 'ALREADY YOURS', line: `${it.name} is on the team. Sell it to get the Bucks back.` })
      return
    }
    if (it.price > left) { say({ kind: 'broke', icon: '💸', title: 'NOT ENOUGH BUCKS', line: `${bucks(it.price - left)} to go. Every $1 of premium and every call ($50) adds up. Go get it! 💼` }); return }
    setS({ ...s, owned: [...s.owned, it.id], use: ONE.includes(it.cat) ? { ...s.use, [it.cat]: it.id } : s.use })
    say({ kind: 'buy', icon: it.icon, title: 'PURCHASED!', line: `${it.name}. ${it.line}` })
  }
  const startMission = (who: string, m: Mission, pay: number, mins: number) => {
    const t = Date.now()
    setS({ ...s, missions: { ...(s.missions || {}), [who]: { mission: m.id, start: t, end: t + mins * 60_000, pay } } })
    say({ kind: 'info', icon: '🎯', title: 'MISSION STARTED', line: `${m.name}. Back in ${mins >= 60 ? Math.round(mins / 6) / 10 + ' hours' : mins + ' minutes'} with ${bucks(pay)}.` })
  }
  // a delivery job in drive mode pays straight into the bank
  const earn = (n: number, why: string) => { setS((x) => ({ ...x, mbucks: (x.mbucks || 0) + n })); say({ kind: 'buy', icon: '📦', title: 'JOB DONE', line: `+${bucks(n)} · ${why}` }) }
  const collect = (who: string) => {
    const r = s.missions?.[who]; if (!r || Date.now() < r.end) return
    const rest = { ...(s.missions || {}) }; delete rest[who]
    setS({ ...s, missions: rest, mbucks: (s.mbucks || 0) + r.pay })
    say({ kind: 'buy', icon: '💰', title: 'MISSION PASSED', line: `+${bucks(r.pay)} Agency Bucks. RESPECT +` })
  }
  const sell = (it: Item) => {
    if (it.price === 0) return
    const rest = { ...(s.missions || {}) }; delete rest[it.id]
    setS({ ...s, missions: rest, owned: s.owned.filter((x) => x !== it.id), use: s.use[it.cat] === it.id ? { ...s.use, [it.cat]: SHOP.find((i) => i.cat === it.cat && i.price === 0)!.id } : s.use })
    say({ kind: 'info', icon: '💵', title: 'SOLD', line: `${it.name}. ${bucks(it.price)} back in the bank.` })
  }
  const go = () => { setDrive((n) => n + 1); say({ kind: 'info', icon: ride.icon, title: ride.id === 'jet' ? 'WHEELS UP!' : 'VROOOM!', line: ride.id === 'jet' ? 'Next stop: the client meeting in Cabo.' : ride.id === 'sedan' ? 'Putt-putt-putt… she’s not fast, but she’s paid off.' : `The ${ride.name} takes the long way past the competition’s office.` }) }

  return (
    <>
      <PageHead kicker="Career mode · living the agency dream" title="Agency Tycoon" sub="You’re the agency owner now. You start with a $25,000 signing bonus; every dollar of premium you write this year and every call you make ($50 each) adds Agency Bucks, and so does your crew: send them on missions. Clear every real goal for the day and the agency banks $10,000 more. Build the agency, hire your crew, upgrade their rigs and pick your ride. Just a game: no real money, nothing changes in Declara." />
      <section className="hgx tyc" aria-label="Your agency">
        <div className="hgx-head">
          <div><p className="hgx-kick">LV {lv} · {rankOf(lv).toUpperCase()} · {owner ? 'THE WHOLE AGENCY’S BUCKS' : 'YOUR BUCKS'}</p>
            <h2 className="hgx-title"><input className="tyc-name" value={s.name} maxLength={40} onChange={(e) => setS({ ...s, name: e.target.value })} aria-label="Your agency’s name" style={{ color: s.sign }} /></h2></div>
          <div className="hgx-head-r"><div className="hgx-score" title={`${bucks(earned)} earned (${bucks(s.mbucks || 0)} from missions, ${bucks(real)} real-mission bonuses) · ${bucks(spent)} spent`}><span>AGENCY BUCKS</span><b className="tyc-bank">{d.data ? bucks(left) : '…'}</b></div></div>
        </div>

        {/* the scene: the building, inside it the team at their computers and the decor, and the ride out front */}
        <div className="tyc-scene">
          <TycoonWorld name={s.name} sign={s.sign} office={office.id} officeName={office.name} ride={ride.id} rideName={ride.name} drive={drive} banner={banner}
            staff={staff.map((x) => ({ id: x.id, icon: x.icon, name: x.name }))} tech={{ icon: tech.icon, name: tech.name }} decor={decor.map((x) => ({ id: x.id, icon: x.icon, name: x.name }))}
            bucks={d.data ? bucks(left) : '…'} stars={owner ? 5 : d.data?.stars ?? 0} />
          <div className="tyc-hud">
            <span className="tyc-drivebtns"><button type="button" className="hgx-btn go tyc-drive" onClick={() => setDriving(true)}>🎮 Drive it · go inside the agency</button>
              <button type="button" className="hgx-btn" onClick={go}>{ride.id === 'jet' ? '🛫 Take off' : '🔑 Quick spin'}</button>
              <a className="hgx-btn tyc-qc" href={import.meta.env.BASE_URL + 'quote-city/index.html'} target="_blank" rel="noreferrer">🌴 Play Quote City: 408</a></span>
            <label className="tyc-colors">Sign color {SIGNS.map((c) => <button key={c} type="button" className={s.sign === c ? 'on' : ''} style={{ background: c }} onClick={() => setS({ ...s, sign: c })} aria-label={`Sign color ${c}`} />)}</label>
          </div>
        </div>

        {driving && <DriveMode ride={ride.id} rideName={ride.name} sign={s.sign} name={s.name} crew={staff.map((x) => ({ id: x.id, icon: x.icon, name: x.name }))} tech={tech.id}
          decor={decor.map((x) => ({ id: x.id, icon: x.icon }))} running={s.missions || {}} manager={s.owned.includes('manager')} dog={s.owned.includes('dog')}
          onStart={startMission} onCollect={collect} onEarn={earn} onClose={() => setDriving(false)} />}
        {/* the crew's missions: they earn Agency Bucks */}
        <TycoonMissions crew={staff.map((x) => ({ id: x.id, icon: x.icon, name: x.name }))} tech={tech.id} manager={s.owned.includes('manager')} dog={s.owned.includes('dog')}
          running={s.missions || {}} realDays={d.data?.realDays || []} onStart={startMission} onCollect={collect} />

        {/* the shop */}
        <div className="ts-days tyc-tabs" role="tablist">{CATS.map((c) => <button key={c.k} type="button" role="tab" aria-selected={cat === c.k} className={cat === c.k ? 'on' : ''} onClick={() => setCat(c.k)}>{c.i} {c.t}</button>)}</div>
        <div className="tyc-shop">{SHOP.filter((i) => i.cat === cat).map((it) => {
          const own = s.owned.includes(it.id), using = ONE.includes(it.cat) && s.use[it.cat] === it.id, can = own || it.price <= left
          return (
            <div key={it.id} className={'tyc-item' + (own ? ' own' : '') + (using ? ' use' : '') + (!can ? ' locked' : '')}>
              <span className="tyc-i" aria-hidden="true">{it.icon}</span>
              <b>{it.name}</b><small>{it.line}</small>
              <em>{it.price ? bucks(it.price) : 'Free'}</em>
              <div className="tyc-act">
                {using ? <span className="tyc-tag">IN USE</span> : <button type="button" className={'hgx-btn' + (own ? '' : can ? ' go' : ' tyc-lock')} onClick={() => buy(it)}>{own ? (ONE.includes(it.cat) ? 'Use' : 'Owned ✓') : can ? 'Buy' : `🔒 ${bucks(it.price - left)} to go`}</button>}
                {own && it.price > 0 && <button type="button" className="hgx-btn tyc-sell" onClick={() => sell(it)}>Sell</button>}
              </div>
            </div>
          )
        })}</div>
      </section>
    </>
  )
}
