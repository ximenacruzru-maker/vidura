// Former staff (their Declara login turned off): live boards list their past calls and transfers under "Archived"
// rather than by name, so the totals stay whole. Pay records (Payroll, My Pay, SDR pay) keep their names.
import { supabase } from './supabase'
import { tidyName } from './teamToday'
import { useAsync } from './useAsync'

export const ARCHIVED = 'Archived'
let cached: Promise<Set<string>> | null = null

/** the names (full, and first names no current teammate shares) of people who've left, lower-cased */
export function formerStaff(): Promise<Set<string>> {
  cached ||= Promise.resolve(supabase.rpc('former_staff'))
    .then((r) => new Set(((r.data || []) as string[]).map(tidyName)))
    .catch(() => new Set<string>())
  return cached
}

/** "Archived" for someone who's left, else the name as it was */
export function archive<T extends string | null | undefined>(name: T, former: Set<string> | null | undefined): T | typeof ARCHIVED {
  return former && former.size && name && former.has(tidyName(name)) ? ARCHIVED : name
}

export function useFormerStaff() { return useAsync(formerStaff, []).data || null }
