// The agency's onboarding playbook ("The First 10 Days"), shown as a step of new-hire onboarding. Its content is the
// agency's own internal training standard, so it lives in the database (reference_data key "onboarding_playbook",
// readable by the agency's staff) rather than in this public code; an agency without one simply doesn't get the step.
// Each day a new hire finishes is checked off in onboarding_progress as "playbook:day<N>" (not one of the steps that
// gate the move to the full app).
import { supabase } from './supabase'

export interface PlaybookDay { n: number; short: string; week: string; title: string; goal: string; blocks: [string, string][]; outcome: string; evidence: string }
export interface Playbook {
  title: string; subtitle: string; tagline: string; version?: string
  stats: [string, string][]; note: string; schedule: string
  checkpoints: [string, string][]; cadence: string[]; tools: string
  days: PlaybookDay[]
  week3: { intro: string; standards: [string, string][] }
  scorecard: string[]; decisions: [string, string][]; boundaries: string[]
}

export const PLAYBOOK_KEY = 'onboarding_playbook'
export const playbookDayStep = (n: number) => `playbook:day${n}`

export async function getPlaybook(): Promise<Playbook | null> {
  const { data, error } = await supabase.from('reference_data').select('data').eq('key', PLAYBOOK_KEY).maybeSingle()
  if (error) return null
  const p = (data?.data || null) as Playbook | null
  return p && Array.isArray(p.days) && p.days.length ? p : null
}

/** The agency's practice logins for the carrier sandbox (reference_data "onboarding_sandbox"), shown on the sandbox step. */
export interface SandboxLogins { note?: string; logins: { user: string; password: string }[] }
export async function getSandbox(): Promise<SandboxLogins | null> {
  const { data, error } = await supabase.from('reference_data').select('data').eq('key', 'onboarding_sandbox').maybeSingle()
  if (error) return null
  const s = (data?.data || null) as SandboxLogins | null
  return s && Array.isArray(s.logins) && s.logins.length ? s : null
}
