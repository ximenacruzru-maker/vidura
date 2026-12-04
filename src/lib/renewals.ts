// Renewals on a policy in Books: upload the renewal as proof (required), then mark it renewed (moves its term forward
// and keeps a history). The renewal is filed with the client's documents (and in their portal), and Claude reads it
// (dates, premium, policy number) to fill the update in; and notes on the policy. Updating a policy is for owners and admins (the
// database allows only them); notes are for everyone on staff.
import { supabase } from './supabase'
import type { BookPolicy } from './books'

export interface RenewalRecord { on: string; by: string; from_exp: string | null; to_exp: string | null; premium_before: number | null; premium_after: number | null; doc_id?: string | null; source: 'manual' | 'ai' }
export interface RenewalFields { effective: string | null; expiration: string | null; premium: number | null; policy_number: string | null; carrier: string | null; insured: string | null; product: string | null; summary: string | null }
export interface PolicyNote { id: number; policy_id: string; body: string; author: string | null; created_by: string | null; created_at: string }

const iso = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null)
const pad = (n: number) => String(n).padStart(2, '0')
/** a term's end a year (or six months) after its start */
export function nextTerm(from: string, months = 12) {
  const d = new Date(from + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + months)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
export const lastRenewal = (p: BookPolicy): RenewalRecord | null => { const r = (p.data?.renewals || []) as RenewalRecord[]; return r.length ? r[r.length - 1] : null }

/** Files the renewal with the client's documents (and their portal): storage plus a documents row tied to the policy. */
export async function uploadRenewal(file: File, p: BookPolicy, agencyId: string) {
  const ext = (file.name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || 'pdf'
  const id = `renewal-${p.id}-${Date.now()}`
  const path = `${agencyId}/renewal/${id}.${ext}`
  const up = await supabase.storage.from('documents').upload(path, file, { upsert: false, contentType: file.type || 'application/pdf' })
  if (up.error) throw up.error
  const { error } = await supabase.from('documents').insert({
    id, category: 'renewal', account_id: p.account_id, policy_number: p.policy_number, title: `Renewal — ${p.insured || p.policy_number || 'policy'}`,
    file_name: file.name, mime: file.type || 'application/pdf', storage_path: path, size_bytes: file.size, admin_only: false, uploaded: true,
  })
  if (error) throw error
  return id
}

const b64 = (file: File) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => bad(r.error); r.readAsDataURL(file) })

/** Claude reads the renewal (a PDF or a photo of it) and returns the new term, premium and policy details. */
export async function readRenewal(file: File, p: BookPolicy): Promise<RenewalFields> {
  const data = await b64(file)
  const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name)
  const media = isPdf ? 'application/pdf' : (file.type || 'image/jpeg')
  const doc = isPdf ? { type: 'document', source: { type: 'base64', media_type: media, data } } : { type: 'image', source: { type: 'base64', media_type: media, data } }
  const system = 'You read insurance renewal documents (renewal offers, declarations pages, renewal notices) for an insurance agency. ' +
    'Return only a JSON object, no other text, with these keys: effective (the new term start, YYYY-MM-DD), expiration (the new term end, YYYY-MM-DD), ' +
    'premium (the new total term premium as a number, no symbols), policy_number, carrier, insured, product (the line, e.g. Homeowners, Auto, BOP), ' +
    'summary (one short sentence on what changed, e.g. premium up 8% at renewal). Use null for anything the document does not show. Never guess a date or amount.'
  const known = `The policy on file: ${[p.product, p.carrier, p.policy_number && `#${p.policy_number}`, p.insured, p.expiration && `current term ends ${p.expiration}`, p.premium != null && `premium ${p.premium}`].filter(Boolean).join(', ')}.`
  const { data: res, error } = await supabase.functions.invoke('ai-proxy', { body: { system, max_tokens: 4000, messages: [{ role: 'user', content: [doc, { type: 'text', text: `${known}\nRead the renewal and return the JSON.` }] }] } })
  if (error) {
    const msg = await (error as any).context?.json?.().then((j: any) => j.error).catch(() => null)
    throw new Error(msg || error.message)
  }
  if (res?.error) throw new Error(res.error)
  if (res?.stop_reason === 'refusal') throw new Error('The document couldn’t be read. Enter the new term yourself.')
  const text = ((res?.content || []) as { type: string; text?: string }[]).filter((b) => b.type === 'text').map((b) => b.text).join('\n')
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) throw new Error('The document couldn’t be read. Enter the new term yourself.')
  let j: any
  try { j = JSON.parse(m[0]) } catch { throw new Error('The document couldn’t be read. Enter the new term yourself.') }
  const prem = j.premium == null ? null : Number(String(j.premium).replace(/[^0-9.]/g, ''))
  return { effective: iso(j.effective), expiration: iso(j.expiration), premium: prem != null && isFinite(prem) && prem > 0 ? prem : null,
    policy_number: j.policy_number ? String(j.policy_number) : null, carrier: j.carrier ? String(j.carrier) : null, insured: j.insured ? String(j.insured) : null,
    product: j.product ? String(j.product) : null, summary: j.summary ? String(j.summary) : null }
}

/** Marks the policy renewed: the new term (and premium, when given), status Active, and a line in its renewal history. */
export async function applyRenewal(p: BookPolicy, f: { effective: string; expiration: string; premium: number | null; policy_number?: string | null }, by: string, docId: string | null, source: 'manual' | 'ai') {
  if (!docId) throw new Error('Upload the renewal first: a policy can only be marked renewed with the renewal on file.')
  const rec: RenewalRecord = { on: new Date().toISOString(), by, from_exp: p.expiration, to_exp: f.expiration, premium_before: p.premium, premium_after: f.premium ?? p.premium, doc_id: docId, source }
  const data: Record<string, any> = { ...(p.data || {}), renewals: [...((p.data?.renewals || []) as RenewalRecord[]), rec] }
  // the imported record keeps its own copy of the term and premium (the dashboards read it): move those along too
  // (in the format each field already uses: 2027-05-01 or 05/01/2027)
  const like = (old: unknown, isoDate: string) => (typeof old === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(old) ? `${isoDate.slice(5, 7)}/${isoDate.slice(8, 10)}/${isoDate.slice(0, 4)}` : isoDate)
  for (const k of ['renewal', 'expiration', 'termTo']) if (k in data && data[k] != null) data[k] = like(data[k], f.expiration)
  for (const k of ['start', 'inception', 'effective', 'termFrom']) if (k in data && data[k] != null) data[k] = like(data[k], f.effective)
  if (f.premium != null) for (const k of ['premium', 'annualPremium']) if (k in data && typeof data[k] === 'number') data[k] = f.premium
  const patch: Record<string, unknown> = { effective: f.effective, expiration: f.expiration, status: 'Active', data }
  if (f.premium != null) patch.premium = f.premium
  if (f.policy_number && f.policy_number !== p.policy_number) patch.policy_number = f.policy_number
  const { error } = await supabase.from('book_policies').update(patch).eq('id', p.id)
  if (error) throw error
}

export async function getNotes(policyId: string): Promise<PolicyNote[]> {
  const { data, error } = await supabase.from('policy_notes').select('id, policy_id, body, author, created_by, created_at').eq('policy_id', policyId).order('created_at', { ascending: false })
  if (error) throw error
  return (data || []) as PolicyNote[]
}
export async function addNote(p: BookPolicy, body: string, author: string) {
  const { data: u } = await supabase.auth.getUser()
  const { error } = await supabase.from('policy_notes').insert({ policy_id: p.id, account_id: p.account_id, body: body.trim(), author, created_by: u.user?.id })
  if (error) throw error
}
export async function deleteNote(id: number) {
  const { error } = await supabase.from('policy_notes').delete().eq('id', id)
  if (error) throw error
}
