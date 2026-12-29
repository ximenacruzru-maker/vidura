// A producer's folio goal, day by day: the premium written so far against where an even pace would have them. The goal is
// spread over the folio's selling days (Monday–Friday, less Christmas and New Year's Day). Today counts as one of the
// days gone by in the expected pace, and as one of the days left in what's needed a day, since it can still be sold in.
// Weekend and holiday sales count toward the goal. Plain functions, no reads (tests/unit/folio-pace.mjs).

/** days the office is closed every year (MM-DD) */
const CLOSED = ['12-25', '01-01']
const next = (iso: string) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10) }
export const sellingDay = (iso: string) => { const wd = new Date(iso + 'T12:00:00Z').getUTCDay(); return wd !== 0 && wd !== 6 && !CLOSED.includes(iso.slice(5)) }

export type PaceStatus = 'good' | 'warn' | 'bad'
/** on or ahead of pace, behind by up to 15% of where they should be, or further behind than that */
export const paceStatus = (actual: number, expected: number): PaceStatus => (actual >= expected - 0.005 ? 'good' : actual >= expected * 0.85 ? 'warn' : 'bad')

export interface TrackDay { day: string; written: number; total: number; expected: number; diff: number; status: PaceStatus; future: boolean }
export interface Track {
  goal: number; actual: number; attained: number; expected: number; diff: number; diffPct: number; status: PaceStatus
  /** selling days in the folio, gone by (today included) and left (today included) */
  days: number; dayNo: number; left: number
  /** premium needed each selling day left to reach the goal; null once none are left */
  perDay: number | null
  series: TrackDay[]
}

export function folioTrack(goal: number, sales: { day: string; premium: number }[], start: string, end: string, today: string): Track {
  const by = new Map<string, number>()
  sales.filter((s) => s.day >= start && s.day <= end && s.day <= today).forEach((s) => by.set(s.day, (by.get(s.day) || 0) + (Number(s.premium) || 0)))
  const all: string[] = []
  for (let d = start; d <= end; d = next(d)) all.push(d)
  const days = all.filter(sellingDay).length
  let gone = 0, total = 0
  const series: TrackDay[] = []
  for (const day of all) {
    const sell = sellingDay(day), written = by.get(day) || 0
    if (sell) gone++
    if (!sell && !by.has(day)) continue
    total += written
    const expected = days ? (goal * gone) / days : goal
    series.push({ day, written, total, expected, diff: total - expected, status: paceStatus(total, expected), future: day > today })
  }
  const dayNo = all.filter((d) => d <= today && sellingDay(d)).length, left = all.filter((d) => d >= today && sellingDay(d)).length
  const expected = days ? (goal * dayNo) / days : 0, diff = total - expected
  return {
    goal, actual: total, attained: goal ? (total / goal) * 100 : 0, expected, diff, diffPct: expected ? (diff / expected) * 100 : 0, status: paceStatus(total, expected),
    days, dayNo, left, perDay: total >= goal ? 0 : left ? (goal - total) / left : null, series,
  }
}
