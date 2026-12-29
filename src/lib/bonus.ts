// The bonus wheel. From Monday 12/21/2026 (RULE_FROM):
//  - a day earns a spin when a producer makes 100 calls AND writes $1,000 in premium that day (spun any day after);
//  - each week, Monday to Sunday, every producer needs 1 completed life app (an app done, not an issued policy; the
//    owner or an admin marks it on the wheel board, life_apps_done). Missing it locks new spins the next week until
//    that week's life app is done (from its day on); spins already earned are never taken away. No cash for the app.
// Before 12/21 the old rule stands (a life policy sold, or both personal goals reached), so spins earned then still count.
// Shannon can still spin for anyone, any day. The spin itself happens on the server (spin_bonus_wheel checks the same
// rule and picks the prize; spin_bonus_wheel_for is the owner's); everyone sees who won what, and the owner and admins
// mark prizes paid.
import { supabase } from './supabase'
import { addDays } from './format'
import { effectiveGoals, samePerson } from './goals'
import { offProduction } from './producers'
import { callAgent, UNANSWERED } from './ricochet'

export const WHEEL = ['$5 cash', '$10 cash', '$25 cash', 'Lunch on Shannon', 'Surprise gift']
export const WHEEL_FROM = '2026-11-30'
/** the calls + premium day and the weekly life app start here (a Monday) */
export const RULE_FROM = '2026-12-21'
export const CALLS_NEED = 100, PREM_NEED = 1000

/** the Monday of a day's week (weeks run Monday to Sunday) */
export const weekOf = (day: string) => addDays(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7))
export interface LifeApp { id: number; name: string; day: string }
export async function getLifeApps(from: string, to: string): Promise<LifeApp[]> {
  const { data, error } = await supabase.from('life_apps_done').select('id, name, day').gte('day', from).lte('day', to).order('day').limit(2000)
  if (error) return []
  return (data || []) as LifeApp[]
}
/** the owner or an admin marks a producer's completed life app on a day, or takes one back */
export async function markLifeApp(name: string, day: string) {
  const { error } = await supabase.from('life_apps_done').insert({ name, day })
  if (error) throw new Error(error.message)
}
export async function unmarkLifeApp(id: number) {
  const { error } = await supabase.from('life_apps_done').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
/** a producer's life app for the week a day is in: the first one done that week (or none), whether last week's was
 *  missed, and whether new spins are locked on that day (last week missed and this week's not done yet by that day) */
export function lifeWeek(name: string, day: string, apps: LifeApp[]) {
  const ws = weekOf(day), we = addDays(ws, 6), prev = addDays(ws, -7)
  const mine = apps.filter((a) => samePerson(a.name, name))
  const done = mine.filter((a) => a.day >= ws && a.day <= we).sort((a, b) => (a.day < b.day ? -1 : 1))[0] || null
  const tracked = prev >= RULE_FROM // the week before counts once it's a rule week
  const missedLast = tracked && !mine.some((a) => a.day >= prev && a.day < ws)
  const locked = missedLast && !(done && done.day <= day)
  return { from: ws, to: we, done, missedLast, locked }
}
export interface Spin { id: number; name: string; day: string; prize: string; spun_at: string; paid: boolean; paid_at: string | null }

export async function getSpins(from = WHEEL_FROM): Promise<Spin[]> {
  const { data, error } = await supabase.from('bonus_spins').select('id, name, day, prize, spun_at, paid, paid_at').gte('day', from).order('spun_at', { ascending: false }).limit(500)
  if (error) return []
  return (data || []) as Spin[]
}

/** Before 12/21 (the old rule): a life policy sold that day, or both personal goals (calls and premium) set and reached. */
const oldSpin = (calls: number, callGoal: number | null | undefined, premium: number, premGoal: number | null | undefined, life = false) =>
  life || (callGoal != null && Number(callGoal) > 0 && premGoal != null && Number(premGoal) > 0 && calls >= Number(callGoal) && premium >= Number(premGoal))
/** From 12/21: 100 calls and $1,000 premium that day, and not locked by a missed life app week. The server's
 *  spin_bonus_wheel checks the same. */
export const dayEarned = (calls: number, premium: number) => calls >= CALLS_NEED && premium >= PREM_NEED
const isLifeSale = (x: { line?: string | null; carrier?: string | null }) => /life/i.test(x.line || '') || /life/i.test(x.carrier || '')
type Sale = { sale_date: string; producer: string | null; premium: number | string | null; line: string | null; carrier: string | null }
const salesBetween = (from: string, to: string) => supabase.from('policies_sold').select('sale_date, producer, premium, line, carrier').gte('sale_date', from).lte('sale_date', to).limit(10000)
  .then((r) => ((r.data || []) as Sale[]))

/** a person's days from `from` to `to`: goals reached (met), and whether the day earned a spin (spin) */
export async function goalDays(name: string, from: string, to: string): Promise<TeamDay[]> {
  return (await teamGoalDays(from, to)).filter((r) => samePerson(r.name, name)).sort((a, b) => (a.day < b.day ? -1 : 1))
}

/** the days a person has earned a spin and not spun yet (oldest first) */
export async function spinsOwed(name: string, today: string, spins: Spin[]): Promise<string[]> {
  const done = new Set(spins.filter((s) => samePerson(s.name, name)).map((s) => s.day))
  return (await goalDays(name, WHEEL_FROM, addDays(today, -1))).filter((d) => d.spin && !done.has(d.day)).map((d) => d.day).sort()
}

export async function spinWheel(day: string): Promise<{ prize: string; already: boolean }> {
  const { data, error } = await supabase.rpc('spin_bonus_wheel', { p_day: day })
  if (error) throw new Error(error.message)
  const r = ((data || []) as { prize: string; already: boolean }[])[0]
  if (!r) throw new Error('The wheel didn’t answer. Try again.')
  return r
}

/** the owner spins the wheel for anyone on any day, goals or not (the server picks the prize) */
export async function spinWheelFor(name: string, day: string): Promise<{ prize: string; already: boolean }> {
  const { data, error } = await supabase.rpc('spin_bonus_wheel_for', { p_name: name, p_day: day })
  if (error) throw new Error(error.message)
  const r = ((data || []) as { prize: string; already: boolean }[])[0]
  if (!r) throw new Error('The wheel didn’t answer. Try again.')
  return r
}

export async function markPaid(id: number, paid: boolean) {
  const { error } = await supabase.from('bonus_spins').update({ paid, paid_at: paid ? new Date().toISOString() : null }).eq('id', id)
  if (error) throw new Error(error.message)
}

export interface TeamDay { name: string; day: string; set: boolean; met: boolean; spin: boolean; life: boolean; calls: number; callGoal: number | null; premium: number; premGoal: number | null
  /** from 12/21: 100 calls and $1,000 reached that day (a spin unless locked) */
  quest: boolean
  /** from 12/21: new spins locked that day (last week's life app missed, this week's not done yet) */
  locked: boolean }
/** everyone's goals and calls + premium on each day from `from` to `to` (one read of the goals, calls, sales and life apps) */
export async function teamGoalDays(from: string, to: string): Promise<TeamDay[]> {
  if (to < from) return []
  const [goals, calls, sales, apps, off] = await Promise.all([
    effectiveGoals(from, to).catch(() => []),
    supabase.rpc('calls_by_day', { p_from: from, p_to: to }).then((r) => ((r.data || []) as { day: string; agent: string | null; calls: number }[])),
    salesBetween(from, to),
    to >= RULE_FROM ? getLifeApps(addDays(weekOf(from), -7), to) : Promise.resolve([] as LifeApp[]),
    offProduction(),
  ])
  const callsOf = (name: string, day: string) => calls.filter((x) => x.day === day && samePerson(x.agent, name)).reduce((t, x) => t + (Number(x.calls) || 0), 0)
  const salesOf = (name: string, day: string) => sales.filter((x) => x.sale_date === day && samePerson(x.producer, name))
  const row = (name: string, day: string, g?: { calls: number | null; revenue: number | string | null }): TeamDay => {
    const c = callsOf(name, day), mine = salesOf(name, day)
    const p = mine.reduce((t, x) => t + (Number(x.premium) || 0), 0), life = mine.some(isLifeSale)
    const callGoal = g?.calls ?? null, premGoal = g?.revenue == null ? null : Number(g.revenue)
    const set = callGoal != null || premGoal != null
    const met = set && (callGoal == null || c >= callGoal) && (premGoal == null || p >= premGoal)
    if (day < RULE_FROM) return { name, day, set, met, calls: c, callGoal, premium: p, premGoal, life, quest: false, locked: false, spin: oldSpin(c, callGoal, p, premGoal, life) }
    const quest = dayEarned(c, p), locked = lifeWeek(name, day, apps).locked
    return { name, day, set, met, calls: c, callGoal, premium: p, premGoal, life, quest, locked, spin: quest && !locked }
  }
  const out: TeamDay[] = goals.map((g) => row(g.name, g.day, g))
  const has = (name: string, day: string) => out.some((o) => o.day === day && samePerson(o.name, name))
  const tidy = (n: string) => n.trim().replace(/\s+/g, ' ')
  // before 12/21: a life policy sold by someone with no goals in effect that day still earned them a spin
  for (const x of sales.filter((y) => y.sale_date < RULE_FROM && isLifeSale(y)))
    if (x.producer && !has(x.producer, x.sale_date)) out.push(row(tidy(x.producer), x.sale_date))
  // from 12/21: anyone who made calls or wrote premium on a day, goals or not
  for (const x of calls) if (x.day >= RULE_FROM && x.agent && callAgent(x.agent) !== UNANSWERED && !has(x.agent, x.day)) out.push(row(tidy(x.agent), x.day))
  for (const x of sales) if (x.sale_date >= RULE_FROM && x.producer && !has(x.producer, x.sale_date)) out.push(row(tidy(x.producer), x.sale_date))
  return out.filter((r) => !off(r.name, r.day))
}
