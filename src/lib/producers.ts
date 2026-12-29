// Who is in active production, and each producer's folio goal (producer_settings, edited in Settings › Producer goals).
// Someone taken out of production leaves the live boards from inactive_from on; earlier days, reports, commissions and
// their login stay as they were.
import { getFolios, getPolicies } from './data'
import { formerStaff } from './formerStaff'
import { supabase } from './supabase'
import { tidyName } from './teamToday'
import { useAsync } from './useAsync'

export interface ProducerSetting { name: string; folio_goal: number | null; active: boolean; inactive_from: string | null }
export interface GoalWindow { start: string; end: string }

let cached: { at: number; p: Promise<ProducerSetting[]> } | null = null
/** everyone's settings (kept for a minute, since every live board asks) */
export function producerSettings(): Promise<ProducerSetting[]> {
  if (!cached || Date.now() - cached.at > 60_000) {
    const p = readSettings()
    cached = { at: Date.now(), p }
    p.catch(() => { cached = null })
  }
  return cached.p
}
async function readSettings(): Promise<ProducerSetting[]> {
  const { data, error } = await supabase.from('producer_settings').select('name, folio_goal, active, inactive_from').order('name')
  if (error) throw error
  return ((data || []) as ProducerSetting[]).map((r) => ({ ...r, folio_goal: r.folio_goal == null ? null : Number(r.folio_goal) }))
}

/** the same person: the full name, or a lone first name where that's all the other system has */
export function isProducer(name: string | null | undefined, who: string) {
  const a = tidyName(name), b = tidyName(who)
  return !!a && !!b && (a === b || (!a.includes(' ') && a === b.split(' ')[0]))
}
/** is this person out of active production on a day */
export const offOn = (list: ProducerSetting[], name: string | null | undefined, day: string) =>
  list.some((s) => !s.active && !!s.inactive_from && day >= s.inactive_from && isProducer(name, s.name))
/** a check for one read: (name, day) → out of active production. Nobody is when the settings can't be read. */
export async function offProduction() {
  const list = await producerSettings().catch(() => [] as ProducerSetting[])
  return (name: string | null | undefined, day: string) => offOn(list, name, day)
}
/** for a board showing up to `day`: who's out of production, and (for calls) the names of anyone who's left as well */
export function useOffBoard(day: string) {
  return useAsync(async () => {
    const [off, former] = await Promise.all([producerSettings().catch(() => [] as ProducerSetting[]), formerStaff()])
    const isOff = (n: string | null | undefined) => offOn(off, n, day)
    return { off: isOff, gone: (n: string | null | undefined) => isOff(n) || (!!n && former.has(tidyName(n))) }
  }, [day]).data
}

/** the folio the goals run over on a day: the folio on file, unless Settings › Producer goals set other dates for it */
export async function goalWindow(day: string): Promise<GoalWindow | null> {
  const { data, error } = await supabase.from('folio_goal_windows').select('start_date, end_date').lte('start_date', day).gte('end_date', day).order('start_date', { ascending: false }).limit(1)
  if (error) throw error
  const w = (data || [])[0] as { start_date: string; end_date: string } | undefined
  if (w) return { start: w.start_date, end: w.end_date }
  const f = (await getFolios()).find((x) => x.start_date <= day && x.end_date >= day)
  return f ? { start: f.start_date, end: f.end_date } : null
}

export interface FolioGoalData { window: GoalWindow | null; people: { name: string; goal: number; sales: { day: string; premium: number }[] }[] }
/** each active producer with a folio goal, and what they've written in the folio so far */
export async function folioGoals(today: string): Promise<FolioGoalData> {
  const [list, window] = await Promise.all([producerSettings(), goalWindow(today)])
  const on = list.filter((s) => s.folio_goal && !offOn(list, s.name, today))
  if (!window || !on.length) return { window, people: [] }
  const sold = await getPolicies(window.start, today < window.end ? today : window.end)
  return { window, people: on.map((s) => ({ name: s.name, goal: Number(s.folio_goal), sales: sold.filter((p) => isProducer(p.producer, s.name)).map((p) => ({ day: p.sale_date, premium: p.premium })) })) }
}

export async function saveProducer(s: ProducerSetting) {
  const { error } = await supabase.from('producer_settings').upsert({ ...s, updated_at: new Date().toISOString() }, { onConflict: 'agency_id,name' })
  cached = null
  if (error) throw error
}
/** the goal folio's dates; `was` is the start it had, so a changed start moves it rather than adding a second one */
export async function saveGoalWindow(w: GoalWindow, was: string | null) {
  const row = { start_date: w.start, end_date: w.end, updated_at: new Date().toISOString() }
  if (was) {
    const { data, error } = await supabase.from('folio_goal_windows').update(row).eq('start_date', was).select('id')
    if (error) throw error
    if (data?.length) return
  }
  const { error } = await supabase.from('folio_goal_windows').upsert(row, { onConflict: 'agency_id,start_date' })
  if (error) throw error
}
