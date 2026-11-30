// The Arcade theme's player HUD (the top bar, Arcade only): your level and XP for the folio, coins (policies sold) and
// your PTO combo — Declara as a video game. XP comes from the work itself: 5 XP a call and 1 XP for every $20 of premium
// written this folio (the owner plays for the whole agency: 1 XP for every $100 the agency writes). Each level needs
// 100 XP more than the last. Levelling up shows a LEVEL UP banner; the first visit of the day says PLAYER 1 READY with
// today's quests (the goals set on the Hunter Goal Scoreboard). Read-only: it only reads what's already in Declara.
import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { getFolios } from '../lib/data'
import { todayPacific } from '../lib/format'
import { actuals, myDailyGoal, samePerson, streakData, streakFor } from '../lib/goals'
import { supabase } from '../lib/supabase'

interface Hud { xp: number; coins: number; combo: number; quests: string | null }
/** level from XP: level n needs 100·n more XP than level n−1 (100, 300, 600, 1000 …) */
export function levelOf(xp: number) {
  let lv = 1, need = 100, base = 0
  while (xp >= base + need) { base += need; lv++; need = 100 * lv }
  return { lv, into: xp - base, need }
}
const KEY = 'declara_arcade_v1'
const store = (): Record<string, any> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
const keep = (o: Record<string, any>) => { try { localStorage.setItem(KEY, JSON.stringify(o)) } catch { /* private mode */ } }

export default function ArcadeHud() {
  const { me } = useAuth()
  const [hud, setHud] = useState<Hud | null>(null)
  const [toast, setToast] = useState<{ t: string; s: string } | null>(null)
  const name = me?.producer_name || me?.display_name || ''
  const owner = me?.role === 'owner'

  useEffect(() => {
    if (!name) return
    let live = true
    const today = todayPacific()
    ;(async () => {
      const folios = await getFolios().catch(() => [])
      const f = folios.find((x) => x.start_date <= today && today <= x.end_date) || folios[0]
      const from = f?.start_date || today.slice(0, 8) + '01'
      let xp = 0, coins = 0
      if (owner) {
        const { data } = await supabase.from('policies_sold').select('premium').gte('sale_date', from).lte('sale_date', today).limit(5000)
        const rows = (data || []) as { premium: number | string | null }[]
        xp = Math.round(rows.reduce((t, r) => t + (Number(r.premium) || 0), 0) / 100); coins = rows.length
      } else {
        const [a, sold] = await Promise.all([
          actuals(name, from, today).catch(() => ({ calls: 0, revenue: 0 })),
          supabase.from('policies_sold').select('producer').gte('sale_date', from).lte('sale_date', today).limit(5000)
            .then((r) => ((r.data || []) as { producer: string | null }[]).filter((x) => samePerson(x.producer, name)).length),
        ])
        xp = a.calls * 5 + Math.round(a.revenue / 20); coins = sold
      }
      const [sd, g] = await Promise.all([streakData(today).catch(() => null), myDailyGoal(name, today).catch(() => ({ goal: null, set: false }))])
      const combo = sd ? streakFor(name, sd, today).run : 0
      const q = g.set && g.goal ? [g.goal.calls != null ? `${g.goal.calls} calls` : '', g.goal.revenue != null ? `$${Math.round(g.goal.revenue).toLocaleString('en-US')} premium` : ''].filter(Boolean).join(' · ') : null
      if (!live) return
      setHud({ xp, coins, combo, quests: q })
      // LEVEL UP since the last visit; PLAYER 1 READY on the first visit of the day
      const s = store(), mine = s[name] || {}, { lv } = levelOf(xp)
      if (mine.lv && lv > mine.lv) setToast({ t: 'LEVEL UP!', s: `You reached level ${lv}. Keep it going!` })
      else if (mine.day !== today) setToast({ t: 'PLAYER 1 READY', s: q ? `Today’s quests: ${q}` : owner ? 'Press start: the team’s board is live.' : 'Set today’s quests on your Hunter Goal Scoreboard.' })
      s[name] = { lv, day: today }; keep(s)
    })()
    return () => { live = false }
  }, [name, owner])

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t) }, [toast])

  if (!hud) return null
  const { lv, into, need } = levelOf(hud.xp)
  return <>
    <div className="ahud" title={`Level ${lv} · ${into.toLocaleString('en-US')} of ${need.toLocaleString('en-US')} XP to level ${lv + 1}${owner ? ' (the whole agency’s premium)' : ' · 5 XP a call, 1 XP per $20 written this folio'}`}>
      <span className="ahud-lv">LV<b>{lv}</b></span>
      <span className="ahud-xp" aria-label={`${into} of ${need} XP`}><i style={{ width: Math.min(100, (into / need) * 100) + '%' }} /></span>
      <span className="ahud-c" title="Coins: policies sold this folio">🪙<b>{hud.coins}</b></span>
      {!owner && <span className="ahud-c" title="PTO combo: days in a row with every goal hit">🔥<b>{hud.combo}</b></span>}
    </div>
    {toast && <div className="atoast" role="status" onClick={() => setToast(null)}><b>{toast.t}</b><span>{toast.s}</span></div>}
  </>
}
