// One-off: a video that pops up over the Daily Huddle Report for one person on one day.
// Change these values to aim it at someone else or another day. The repo is public, so the person is matched by their
// Supabase user id (staff_accounts.user_id), never by email.
export const HUDDLE_VIDEO = {
  /** Shannon Sevor (owner, Ironwood): staff_accounts.user_id */
  userId: '3a1c9b35-8c28-424d-a156-aa01f46bf6da',
  /** the only day it shows, as a date in `timeZone` (YYYY-MM-DD) */
  day: '2026-12-07',
  timeZone: 'America/Los_Angeles',
}

/** the date right now in the configured time zone, as YYYY-MM-DD */
export const huddleVideoToday = () => new Date().toLocaleDateString('en-CA', { timeZone: HUDDLE_VIDEO.timeZone })

/** localStorage key that remembers it was closed today, so it shows at most once a day. Deliberately not "declara_…":
 *  those keys are copied to the database by deviceSync and cleared at sign-out; this one stays on this browser only. */
export const huddleVideoKey = (day: string) => `declara-huddle-video-seen:${day}`
