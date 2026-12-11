// Career mode: Declara as an open-world game where the goal is the dream of owning an insurance agency, making millions
// and living it. The player HUD (top bar) shows your rank and level, the cash you've written this folio, your hustle
// stars for today (how close you are to every goal in effect for you) and your PTO combo. XP comes from the work: 5 XP a
// call and 1 XP for every $20 of premium written this folio (the owner plays for the whole agency: 1 XP per $100 the
// agency writes); each level needs 100 XP more than the last, and each level is a step up the ladder from Intern to
// Insurance Mogul, with a piece of the dream unlocked at each one (The Dream board on the Hunter Goal Scoreboard).
// Banners: PLAYER 1 READY on the first visit of the day, MISSION PASSED when today's goals are all reached, PROMOTED when
// you level up. Read-only: it only reads what's already in Declara.
import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { getFolios } from '../lib/data'
import { addDays, todayPacific } from '../lib/format'
import { actuals, CARRY_DAYS, myDailyGoal, samePerson, streakData, streakFor } from '../lib/goals'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/useAsync'

/** the career ladder: one rank per level (level 10 and up is the top) */
export const RANKS = ['Intern', 'Rookie Agent', 'Licensed Agent', 'Producer', 'Top Producer', 'Book Builder', 'Agency Partner', 'Agency Owner', 'Multi-Office Owner', 'Insurance Mogul']
/** the dream, unlocked a piece at a time as you climb */
export const DREAM = [
  { i: '🪑', t: 'Your first desk' }, { i: '🚗', t: 'A reliable ride' }, { i: '🏙️', t: 'City apartment' }, { i: '⌚', t: 'The nice watch' }, { i: '🏎️', t: 'Sports car' },
  { i: '🏢', t: 'Your own office' }, { i: '🏡', t: 'Dream home' }, { i: '🏝️', t: 'Beach house' }, { i: '🛥️', t: 'Yacht weekends' }, { i: '💎', t: 'Insurance empire · $1M+' },
]
export const rankOf = (lv: number) => RANKS[Math.min(RANKS.length, lv) - 1]
/** level from XP: level n needs 100·n more XP than level n−1 (100, 300, 600, 1000 …) */
export function levelOf(xp: number) {
  let lv = 1, need = 100, base = 0
  while (xp >= base + need) { base += need; lv++; need = 100 * lv }
  return { lv, into: xp - base, need }
}

export interface Player { xp: number; cash: number; coins: number; combo: number; quests: string | null; stars: number | null; done: boolean }
/** a player's stats: XP, cash (premium written this folio), coins (policies), PTO combo and today's hustle stars */
export async function loadPlayer(name: string, owner: boolean, today: string): Promise<Player> {
  const folios = await getFolios().catch(() => [])
  const f = folios.find((x) => x.start_date <= today && today <= x.end_date) || folios[0]
  const from = f?.start_date || today.slice(0, 8) + '01'
  const sold = await supabase.from('policies_sold').select('producer, premium').gte('sale_date', from).lte('sale_date', today).limit(5000)
    .then((r) => (r.data || []) as { producer: string | null; premium: number | string | null }[])
  const mine = owner ? sold : sold.filter((x) => samePerson(x.producer, name))
  const cash = mine.reduce((t, r) => t + (Number(r.premium) || 0), 0)
  let xp = Math.round(cash / 100)
  if (!owner) { const a = await actuals(name, from, today).catch(() => ({ calls: 0, revenue: 0 })); xp = a.calls * 5 + Math.round(a.revenue / 20) }
  const [sd, g, now] = await Promise.all([
    owner ? Promise.resolve(null) : streakData(today).catch(() => null),
    myDailyGoal(name, today).catch(() => ({ goal: null, set: false })),
    owner ? Promise.resolve(null) : actuals(name, today, today).catch(() => null),
  ])
  const goal = g.goal && g.goal.day >= addDays(today, -CARRY_DAYS) ? g.goal : null
  const quests = goal ? [goal.calls != null ? `${goal.calls} calls` : '', goal.revenue != null ? `$${Math.round(goal.revenue).toLocaleString('en-US')} premium` : ''].filter(Boolean).join(' · ') || null : null
  const parts = goal && now ? [goal.calls ? Math.min(1, now.calls / goal.calls) : null, goal.revenue ? Math.min(1, now.revenue / goal.revenue) : null].filter((x): x is number => x != null) : []
  const prog = parts.length ? parts.reduce((t, x) => t + x, 0) / parts.length : null
  return { xp, cash, coins: mine.length, combo: sd ? streakFor(name, sd, today).run : 0, quests, stars: prog == null ? null : Math.floor(prog * 5), done: prog != null && prog >= 1 }
}

const KEY = 'declara_arcade_v1'
const store = (): Record<string, any> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
const keep = (o: Record<string, any>) => { try { localStorage.setItem(KEY, JSON.stringify(o)) } catch { /* private mode */ } }
const cashTxt = (n: number) => '$' + Math.round(n).toLocaleString('en-US')

export default function ArcadeHud() {
  const { me } = useAuth()
  const [hud, setHud] = useState<Player | null>(null)
  const [toast, setToast] = useState<{ t: string; s: string; k?: string } | null>(null)
  const name = me?.producer_name || me?.display_name || ''
  const owner = me?.role === 'owner'

  useEffect(() => {
    if (!name) return
    let live = true
    const today = todayPacific()
    loadPlayer(name, owner, today).then((p) => {
      if (!live) return
      setHud(p)
      // PROMOTED since the last visit; MISSION PASSED once today's goals are all reached; PLAYER 1 READY on the first visit of the day
      const s = store(), mine = s[name] || {}, { lv } = levelOf(p.xp)
      if (mine.lv && lv > mine.lv) setToast({ t: 'PROMOTED!', s: `Level ${lv} · you’re now ${rankOf(lv)}. Next stop: ${DREAM[Math.min(DREAM.length - 1, lv)].t}.`, k: 'up' })
      else if (p.done && mine.mission !== today) { setToast({ t: 'MISSION PASSED', s: 'Every quest cleared today · RESPECT + · hit both a calls and a premium goal and the bonus wheel spin unlocks tomorrow 🎡', k: 'win' }); mine.mission = today }
      else if (mine.day !== today) setToast({ t: 'PLAYER 1 READY', s: p.quests ? `Today’s missions: ${p.quests}` : owner ? 'The agency is the mission. Build the empire.' : 'Set today’s missions on your Hunter Goal Scoreboard.' })
      s[name] = { ...mine, lv, day: today }; keep(s)
    })
    return () => { live = false }
  }, [name, owner])

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5500); return () => clearTimeout(t) }, [toast])

  if (!hud) return null
  const { lv, into, need } = levelOf(hud.xp)
  return <>
    <div className="ahud" title={`${rankOf(lv)} · level ${lv} · ${into.toLocaleString('en-US')} of ${need.toLocaleString('en-US')} XP to level ${lv + 1}${owner ? ' (the whole agency’s premium)' : ' · 5 XP a call, 1 XP per $20 written this folio'}`}>
      <span className="ahud-lv">LV<b>{lv}</b></span>
      <span className="ahud-rank">{rankOf(lv)}<span className="ahud-xp" aria-label={`${into} of ${need} XP`}><i style={{ width: Math.min(100, (into / need) * 100) + '%' }} /></span></span>
      <span className="ahud-cash" title={owner ? 'Agency premium written this folio' : 'Premium you’ve written this folio'}>{cashTxt(hud.cash)}</span>
      {!owner && hud.stars != null && <span className="ahud-stars" title="Hustle stars: how close you are to every goal today" aria-label={`${hud.stars} of 5 hustle stars`}>{'★'.repeat(hud.stars)}<em>{'★'.repeat(5 - hud.stars)}</em></span>}
      {!owner && <span className="ahud-c" title="PTO combo: days in a row with every goal hit">🔥<b>{hud.combo}</b></span>}
    </div>
    {toast && <div className={'atoast' + (toast.k ? ' ' + toast.k : '')} role="status" onClick={() => setToast(null)}><b>{toast.t}</b><span>{toast.s}</span></div>}
  </>
}

/** The Dream (the Hunter Goal Scoreboard): the career ladder, where you are on it and the life you're unlocking */
export function DreamBoard({ name, owner }: { name: string; owner?: boolean }) {
  const today = todayPacific()
  const p = useAsync(() => loadPlayer(name, !!owner, today), [name, owner, today])
  if (!p.data) return null
  const { lv, into, need } = levelOf(p.data.xp)
  return (
    <section className="hgx dream" aria-label="The dream">
      <div className="hgx-head">
        <div><p className="hgx-kick">CAREER MODE · FROM INTERN TO INSURANCE MOGUL</p><h2 className="hgx-title">💎 THE DREAM</h2></div>
        <div className="hgx-head-r"><div className="hgx-score"><span>RANK</span><b>{lv}</b></div></div>
      </div>
      <p className="dream-now"><b>{rankOf(lv)}</b><span>{need - into} XP to {rankOf(lv + 1)} · {cashTxt(p.data.cash)} written this folio · 🪙 {p.data.coins} policies</span></p>
      <div className="dream-xp"><i style={{ width: Math.min(100, (into / need) * 100) + '%' }} /></div>
      <ol className="dream-steps">{DREAM.map((d, i) => (
        <li key={d.t} className={i < lv ? 'got' : i === lv ? 'next' : ''} title={`Level ${i + 1} · ${RANKS[i]}`}>
          <span className="dream-i" aria-hidden="true">{i < lv ? d.i : '🔒'}</span><b>{d.t}</b><small>LV {i + 1} · {RANKS[i]}</small>
        </li>
      ))}</ol>
    </section>
  )
}
