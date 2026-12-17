// The bonus wheel: sell a life policy on a day, or reach both your calls goal and your premium goal (the goals you set or
// Shannon set for you, carried over until changed), and you spin the wheel once, any day after: $5 cash, $10 cash, $25
// cash, lunch on Shannon or a surprise gift. Shannon can also spin for anyone he thinks deserves it, any day. The spin
// itself happens on the server (spin_bonus_wheel checks that day's life sales, goals, calls and premium and picks the
// prize; spin_bonus_wheel_for is the owner's); everyone sees who won what, and the owner and admins mark prizes paid.
import { supabase } from './supabase'
import { addDays } from './format'
import { effectiveGoals, samePerson } from './goals'

export const WHEEL = ['$5 cash', '$10 cash', '$25 cash', 'Lunch on Shannon', 'Surprise gift']
export const WHEEL_FROM = '2026-11-30'
export interface Spin { id: number; name: string; day: string; prize: string; spun_at: string; paid: boolean; paid_at: string | null }

export async function getSpins(from = WHEEL_FROM): Promise<Spin[]> {
  const { data, error } = await supabase.from('bonus_spins').select('id, name, day, prize, spun_at, paid, paid_at').gte('day', from).order('spun_at', { ascending: false }).limit(500)
  if (error) return []
  return (data || []) as Spin[]
}

/** A spin: a life policy sold that day earns one on its own (goals or not); otherwise it needs both goals, a calls goal
 *  and a premium goal set for the day and both reached (just one isn't enough). The server's spin_bonus_wheel checks the
 *  same. */
export const spinEarned = (calls: number, callGoal: number | null | undefined, premium: number, premGoal: number | null | undefined, life = false) =>
  life || (callGoal != null && Number(callGoal) > 0 && premGoal != null && Number(premGoal) > 0 && calls >= Number(callGoal) && premium >= Number(premGoal))
const isLifeSale = (x: { line?: string | null; carrier?: string | null }) => /life/i.test(x.line || '') || /life/i.test(x.carrier || '')
type Sale = { sale_date: string; producer: string | null; premium: number | string | null; line: string | null; carrier: string | null }
const salesBetween = (from: string, to: string) => supabase.from('policies_sold').select('sale_date, producer, premium, line, carrier').gte('sale_date', from).lte('sale_date', to).limit(10000)
  .then((r) => ((r.data || []) as Sale[]))

/** did a person reach every goal in effect for them on each day from `from` to `to` (met), and did they earn a spin (spin) */
export async function goalDays(name: string, from: string, to: string): Promise<{ day: string; met: boolean; spin: boolean; set: boolean }[]> {
  if (to < from) return []
  const [goals, calls, sales] = await Promise.all([
    effectiveGoals(from, to).then((g) => g.filter((x) => x.name === name)).catch(() => []),
    supabase.rpc('calls_by_day', { p_from: from, p_to: to }).then((r) => ((r.data || []) as { day: string; agent: string | null; calls: number }[])),
    salesBetween(from, to),
  ])
  const lifeOn = (day: string) => sales.some((x) => x.sale_date === day && samePerson(x.producer, name) && isLifeSale(x))
  const out: { day: string; met: boolean; spin: boolean; set: boolean; life: boolean }[] = goals.map((g) => {
    const c = calls.filter((x) => x.day === g.day && samePerson(x.agent, name)).reduce((t, x) => t + (Number(x.calls) || 0), 0)
    const p = sales.filter((x) => x.sale_date === g.day && samePerson(x.producer, name)).reduce((t, x) => t + (Number(x.premium) || 0), 0)
    const life = lifeOn(g.day)
    return { day: g.day, set: g.calls != null || g.revenue != null, met: (g.calls != null || g.revenue != null) && (g.calls == null || c >= g.calls) && (g.revenue == null || p >= g.revenue),
      spin: spinEarned(c, g.calls, p, g.revenue, life), life }
  })
  // a life policy on a day with no goals in effect still earns the spin
  for (const day of new Set(sales.filter((x) => samePerson(x.producer, name) && isLifeSale(x)).map((x) => x.sale_date)))
    if (!out.some((o) => o.day === day)) out.push({ day, set: false, met: false, spin: true, life: true })
  return out.sort((a, b) => (a.day < b.day ? -1 : 1))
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

export interface TeamDay { name: string; day: string; set: boolean; met: boolean; spin: boolean; life: boolean; calls: number; callGoal: number | null; premium: number; premGoal: number | null }
/** everyone's goals against what they did on each day from `from` to `to` (one read of the goals, calls and sales) */
export async function teamGoalDays(from: string, to: string): Promise<TeamDay[]> {
  if (to < from) return []
  const [goals, calls, sales] = await Promise.all([
    effectiveGoals(from, to).catch(() => []),
    supabase.rpc('calls_by_day', { p_from: from, p_to: to }).then((r) => ((r.data || []) as { day: string; agent: string | null; calls: number }[])),
    salesBetween(from, to),
  ])
  const out: TeamDay[] = goals.map((g) => {
    const c = calls.filter((x) => x.day === g.day && samePerson(x.agent, g.name)).reduce((t, x) => t + (Number(x.calls) || 0), 0)
    const mine = sales.filter((x) => x.sale_date === g.day && samePerson(x.producer, g.name))
    const p = mine.reduce((t, x) => t + (Number(x.premium) || 0), 0), life = mine.some(isLifeSale)
    const set = g.calls != null || g.revenue != null
    return { name: g.name, day: g.day, set, calls: c, callGoal: g.calls, premium: p, premGoal: g.revenue == null ? null : Number(g.revenue), life,
      met: set && (g.calls == null || c >= g.calls) && (g.revenue == null || p >= Number(g.revenue)), spin: spinEarned(c, g.calls, p, g.revenue, life) }
  })
  // a life policy sold by someone with no goals in effect that day still earns them a spin
  for (const x of sales.filter(isLifeSale)) {
    if (!x.producer || out.some((o) => o.day === x.sale_date && samePerson(x.producer, o.name))) continue
    const mine = sales.filter((y) => y.sale_date === x.sale_date && samePerson(y.producer, x.producer))
    const c = calls.filter((y) => y.day === x.sale_date && samePerson(y.agent, x.producer)).reduce((t, y) => t + (Number(y.calls) || 0), 0)
    out.push({ name: x.producer.trim().replace(/\s+/g, ' '), day: x.sale_date, set: false, met: false, spin: true, life: true, calls: c, callGoal: null,
      premium: mine.reduce((t, y) => t + (Number(y.premium) || 0), 0), premGoal: null })
  }
  return out
}
