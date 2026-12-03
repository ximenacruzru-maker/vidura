// The owner's opportunities: the open quotes tagged High Confidence in the AgencyZoom pipeline (personal and commercial
// lines; Low / No Confidence and untagged leads are retired from the list), and accounts at risk of being lost (the same
// red alerts a client sees on their portal). Used by the Executive Dashboard and the report PDFs.
import type { Json, PerfData } from './perf/data'
import type { Account, BookPolicy } from './books'
import { todayPacific } from './format'
import { supabase } from './supabase'

export const ago = (iso: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(iso)) / 86400000))
export const us = (iso: string) => iso.slice(5, 7) + '/' + iso.slice(8, 10) + '/' + iso.slice(0, 4)

/* ---------- High Confidence quotes: open leads in the AgencyZoom pipeline (az_pipeline, refreshed hourly) tagged
   "High Confidence", personal and commercial lines, biggest quoted premium first ---------- */
export interface PipeLead { lead_id: string; name: string; producer: string; quoted_premium: number | string; quote_day: string | null; entered_stage: string | null; stage: string | null; url: string | null }
export async function highConfidencePipe(): Promise<PipeLead[]> {
  const { data, error } = await supabase.from('az_pipeline').select('lead_id, name, producer, quoted_premium, quote_day, entered_stage, stage, url').eq('confidence', 'high')
  if (error) return []
  return (data || []) as PipeLead[]
}
/** the High Confidence quotes, biggest first; with a folio (from–to), only the ones quoted in it */
export function highConfidenceQuotes(D: PerfData, pipe: PipeLead[], from?: string, to?: string) {
  // the lead's lines and carriers, from its quotes on the sales ledger (when it has them)
  const byLead = new Map<string, Json>()
  const byDay: Record<string, Json> = D.WB_EXTRA?.quotes?.byDay || {}
  Object.keys(byDay).sort().forEach((day) => (byDay[day].leads || []).forEach((l: Json) => byLead.set(String(l.leadId || ''), l)))
  const open = pipe.filter((p) => Number(p.quoted_premium) > 0).map((p) => {
    const l = byLead.get(String(p.lead_id)) || {}, quotes: Json[] = l.quotes || []
    return { leadId: p.lead_id, name: p.name, producer: p.producer, quotedPremium: Number(p.quoted_premium) || 0, quoteDay: p.quote_day || p.entered_stage || todayPacific(),
      url: p.url, stage: p.stage, lines: l.lines || [...new Set(quotes.map((q) => q.product).filter(Boolean))].join(', '), carriers: [...new Set(quotes.map((q) => q.carrier).filter(Boolean))].join(', '), leadSource: l.leadSource || '' }
  }).filter((l) => (!from || l.quoteDay >= from) && (!to || l.quoteDay <= to)).sort((a, b) => b.quotedPremium - a.quotedPremium)
  return { top: open.slice(0, 10), count: open.length, total: open.reduce((t, l) => t + l.quotedPremium, 0) }
}

/* ---------- at-risk accounts: the same red alerts a client sees on their portal, across the whole book ---------- */
export interface Risk { account: Account; policy: BookPolicy; issue: string; tier: number; premium: number }
const FINAL = /\bcancel(l)?ed\b(?!.*pending)|\brewritten\b|\bnon-?renewed\b/i
/** Policies about to be lost — the owner's service work: a pending cancellation or non-pay (commercial first),
 *  "action needed", money due now, or a term that ended without a renewal on file. Personal-lines lapses only count
 *  for 60 days (older ones are a data clean-up, not a save). */
export function atRisk(accounts: Account[], policies: BookPolicy[], today: string): Risk[] {
  const byId = new Map(accounts.map((a) => [a.id, a]))
  const out: Risk[] = []
  for (const p of policies) {
    const a = byId.get(p.account_id); if (!a) continue
    const st = p.status || '', biz = /commercial/.test(a.book), prem = Number(p.premium) || 0
    const due = Number(p.data?.amountDueNow) || 0
    const d = p.expiration ? Math.round((Date.parse(p.expiration) - Date.parse(today)) / 86400000) : null
    // a newer policy of the same kind at the same place means it renewed
    const renewed = d != null && d < 0 && policies.some((q) => q !== p && q.account_id === p.account_id && q.product === p.product && (q.location || '') === (p.location || '') && (q.expiration || '') > (p.expiration || ''))
    let issue = '', tier = 0
    if (/non.?pay|cancel|past due|notice of cancel/i.test(st) && !FINAL.test(st)) { issue = `${st}${p.data?.paymentDue ? ` · payment due ${us(String(p.data.paymentDue))}` : ''}`; tier = biz ? 100 : 90 }
    else if (/action/i.test(st)) { issue = 'Action needed'; tier = biz ? 85 : 80 }
    else if (due > 0) { issue = `$${due.toLocaleString()} due now`; tier = biz ? 75 : 70 }
    else if (d != null && d < 0 && !renewed && !FINAL.test(st) && (biz || d >= -60)) { issue = `Term ended ${us(p.expiration!)} — no renewal on file`; tier = biz ? 65 : 60 }
    if (tier) out.push({ account: a, policy: p, issue, tier, premium: prem })
  }
  return out.sort((x, y) => y.tier - x.tier || y.premium - x.premium)
}

