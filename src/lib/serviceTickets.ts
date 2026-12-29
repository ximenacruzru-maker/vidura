// Critical Alerts: AgencyZoom Service Center tickets (az_service_tickets, filled by the agencyzoom-tickets function).
// AgencyZoom is the system of record, so there is nothing here that changes a ticket.
import { addDays, prevWorkday, todayPacific } from './format'
import { supabase } from './supabase'

export interface ServiceTicket {
  ticket_id: string; client: string; subject: string | null; description: string | null; az_category: string | null; alert_category: string | null
  pipeline: string | null; stage: string | null; status: 'New' | 'In Progress' | 'Resolved'; owner: string | null; owner_active: boolean | null
  due_date: string | null; amount_due: number | null; opened_at: string | null; resolved_at: string | null
  resolution: string | null; outcome: string | null; outcome_confirmed: boolean; next_step: string | null
}

export const ALERT_CATEGORIES = ['NonPay Pending Cancel', 'Missing Documents', 'Underwriting', 'Retention/Non-Renewal', 'Expired/Cancelled', 'Invalid Payment', 'Earned Premium Due']
/** how long a resolved alert stays in the table */
export const RESOLVED_DAYS = 7

const pacificDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
const between = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000)

/** the last huddle: 10 AM Pacific on the workday before `today`, so the count doesn't reset while today's huddle is on */
export function lastHuddle(today = todayPacific()) {
  const day = prevWorkday(today)
  const hour = Number(new Date(day + 'T18:00:00Z').toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', hourCycle: 'h23' }))
  return new Date(Date.parse(day + 'T18:00:00Z') + (10 - hour) * 3600000).toISOString()
}

export const daysOpen = (t: ServiceTicket, today: string) => (t.opened_at ? Math.max(0, between(pacificDay(t.opened_at), t.resolved_at ? pacificDay(t.resolved_at) : today)) : null)
/** overdue, due within 7 days (today included), or neither */
export function dueState(t: ServiceTicket, today: string): 'over' | 'soon' | null {
  if (t.status === 'Resolved' || !t.due_date) return null
  return t.due_date < today ? 'over' : t.due_date <= addDays(today, 7) ? 'soon' : null
}

export function summarize(alerts: ServiceTicket[], today: string, since: string) {
  const open = alerts.filter((t) => t.status !== 'Resolved'), resolved = alerts.filter((t) => t.status === 'Resolved' && !!t.resolved_at)
  const recent = resolved.filter((t) => Date.parse(t.resolved_at!) >= Date.parse(since))
  const by = new Map<string, { open: number; over: number }>(ALERT_CATEGORIES.map((c) => [c, { open: 0, over: 0 }]))
  open.forEach((t) => { const c = t.alert_category!, r = by.get(c) || { open: 0, over: 0 }; r.open++; if (dueState(t, today) === 'over') r.over++; by.set(c, r) })
  return {
    open, resolved, by,
    working: open.filter((t) => t.status === 'In Progress').length,
    over: open.filter((t) => dueState(t, today) === 'over').length, soon: open.filter((t) => dueState(t, today) === 'soon').length,
    confirmed: recent.filter((t) => t.outcome_confirmed).length, unconfirmed: recent.filter((t) => !t.outcome_confirmed).length,
  }
}

const COLS = 'ticket_id, client, subject, description, az_category, alert_category, pipeline, stage, status, owner, owner_active, due_date, amount_due, opened_at, resolved_at, resolution, outcome, outcome_confirmed, next_step'

export async function loadCriticalAlerts() {
  const cut = new Date(Date.now() - RESOLVED_DAYS * 86400000).toISOString()
  const table = () => supabase.from('az_service_tickets')
  const [open, done, other, last, ok] = await Promise.all([
    table().select(COLS).not('alert_category', 'is', null).neq('status', 'Resolved').order('due_date', { ascending: true, nullsFirst: false }).limit(1000),
    table().select(COLS).not('alert_category', 'is', null).eq('status', 'Resolved').gte('resolved_at', cut).order('resolved_at', { ascending: false }).limit(500),
    table().select(COLS).is('alert_category', null).neq('status', 'Resolved').order('due_date', { ascending: true, nullsFirst: false }).limit(1000),
    supabase.from('sync_log').select('finished_at, status, details').eq('source', 'agencyzoom-tickets').not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(1),
    supabase.from('sync_log').select('finished_at').eq('source', 'agencyzoom-tickets').in('status', ['success', 'partial']).order('finished_at', { ascending: false }).limit(1),
  ])
  const bad = open.error || done.error || other.error
  if (bad) throw bad
  const l = last.data?.[0] as { status: string; details: { fatal?: string } | null } | undefined
  return {
    alerts: [...(open.data || []), ...(done.data || [])] as ServiceTicket[], other: (other.data || []) as ServiceTicket[],
    syncedAt: ((ok.data?.[0] as { finished_at: string } | undefined)?.finished_at) || null,
    syncError: l?.status === 'error' ? l.details?.fatal || 'The last AgencyZoom read failed' : null,
  }
}

/** Read the Service Center now. Resolves when the read is finished (about 10 seconds); throws with the reason if it fails. */
export async function refreshTickets() {
  const { data, error } = await supabase.functions.invoke('agencyzoom-tickets', { body: {} })
  if (error) {
    let why = ''
    try { why = (await (error as { context?: Response }).context?.json())?.error || '' } catch { /* not JSON */ }
    throw new Error(why || error.message)
  }
  if (!data?.ok) throw new Error(data?.error || 'AgencyZoom could not be read')
  return data as { ok: true; recent?: boolean }
}
