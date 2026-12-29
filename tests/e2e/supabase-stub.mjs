// A stand-in for the Supabase API, so the app can be driven in a browser without a network or a real project.
import fs from 'fs'
import zlib from 'zlib'
import { createRequire } from 'module'
// The demo agency's rows (made up, never a real agency's), dumped under row-level security as the demo owner.
const DB = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../fixtures/northwind.json.gz', import.meta.url))).toString('utf8'))
DB.platform_admins = [{ user_id: 'a62b5895-e9fa-4d54-902c-4a89cf0b3f5d' }] // so the Agencies page is checked too
DB.coi_profile = [] // the COI generator's saved agency details
DB.app_store = [] // what screens save for the signed-in login (kept in memory, so sign-out/sign-in can be checked)
for (const k of Object.keys(DB)) DB[k] = DB[k] || []
// AgencyZoom policies for the last-year comparison: the demo's sales this year, and a somewhat smaller year before
if (!DB.az_policies?.length) DB.az_policies = (DB.daily_sales || []).filter((r) => r.sale_date).flatMap((r, i) => {
  const prior = String(+r.sale_date.slice(0, 4) - 1) + r.sale_date.slice(4)
  const row = (id, day, premium) => ({ agency_id: r.agency_id, policy_id: id, customer_id: String(r.customer_id || i), sold_date: day, premium, producer: r.producer || 'Unassigned', status: i % 17 === 0 ? 0 : 1, customer_name: r.client_name || null, policy_number: 'PN-' + id, carrier: r.carrier || null, policy_type: r.policy_type || null })
  return [row('p' + i, r.sale_date, Number(r.premium) || 0), ...(i % 5 === 0 ? [] : [row('q' + i, prior.endsWith('02-29') ? prior.slice(0, 8) + '28' : prior, Math.round((Number(r.premium) || 0) * 0.86))])]
})
// AgencyZoom Service Center tickets for Critical Alerts (made up): overdue, due soon, closed with and without a confirmed outcome
if (!DB.az_service_tickets?.length) {
  const at = (d) => new Date(Date.now() + d * 864e5).toISOString(), day = (d) => at(d).slice(0, 10)
  const t = (i, client, subject, alert, status, due, opened, o = {}) => ({ agency_id: DB.agencies[0].id, ticket_id: 't' + i, client, subject, description: null, az_category: null, alert_category: alert, pipeline: null, stage: null, status, owner: 'Casey Demo', owner_active: true, due_date: due == null ? null : day(due), amount_due: null, opened_at: at(opened), resolved_at: null, resolution: null, outcome: null, outcome_confirmed: false, next_step: null, ...o })
  DB.az_service_tickets = [
    t(1, 'Harbor Point Bakery', 'Commercial package PN-10442', 'NonPay Pending Cancel', 'In Progress', -2, -9, { amount_due: 418.2, next_step: 'Owner calls back at 2 PM with a new card', outcome: 'left voicemail' }),
    t(2, 'Maria Example', 'Home PN-20871', 'Missing Documents', 'In Progress', 3, -5, { outcome: 'Signed application received', outcome_confirmed: true, next_step: 'Send it to the carrier' }),
    t(3, 'Dale Sample', 'Auto PN-33190', 'Underwriting', 'New', 6, -1, { owner: null }),
    t(4, 'Lee Placeholder', 'Landlord PN-40023', 'Retention/Non-Renewal', 'New', 21, -30, { owner: 'Former Person', owner_active: false, description: 'Carrier is leaving the state. Remarket before the renewal date.' }),
    t(5, 'Sam Testcase', 'Auto PN-51877', 'Invalid Payment', 'Resolved', 0, -4, { resolved_at: at(-0.01), resolution: 'Completed', outcome: 'Payment collected by phone', outcome_confirmed: true }),
    t(6, 'Pat Fixture', 'Home PN-60412', 'Missing Documents', 'Resolved', -1, -40, { resolved_at: at(-0.02), resolution: 'Shot Clock Expired' }),
    t(7, 'Jo Mockup', 'Renewal', null, 'In Progress', null, -12),
  ]
  DB.sync_log = [...(DB.sync_log || []), { agency_id: DB.agencies[0].id, source: 'agencyzoom-tickets', status: 'success', started_at: at(-0.01), finished_at: at(-0.01), details: {} }]
}
// producer folio goals over a folio around today: three of the demo's producers (ahead, a little behind, well behind)
if (!DB.producer_settings?.length) {
  const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10), A = DB.agencies[0].id
  const names = [...new Set((DB.daily_sales || []).map((r) => r.producer).filter(Boolean))].slice(0, 3)
  DB.producer_settings = names.map((name, i) => ({ agency_id: A, name, folio_goal: [8000, 10000, 12000][i], active: true, inactive_from: null }))
  DB.folio_goal_windows = [{ agency_id: A, start_date: day(-12), end_date: day(21) }]
  const sale = (i, d, premium) => ({ ...DB.policies_sold[0], ref: `pol-fg${i}-${d}`, producer: names[i], sale_date: day(d), premium, origin: 'sync' })
  if (DB.policies_sold?.length && names.length === 3) DB.policies_sold = [...DB.policies_sold, sale(0, -9, 1900), sale(0, -4, 2300), sale(1, -8, 3300), sale(2, -6, 1450)]
}
export const store = () => DB.app_store
export const demoAgency = () => DB.agencies[0]
const USER = { id: 'a62b5895-e9fa-4d54-902c-4a89cf0b3f5d', aud: 'authenticated', role: 'authenticated', email: 'demo@vidura.app', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-09-25T00:00:00Z' }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 36000
const JWT = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: USER.id, role: 'authenticated', aud: 'authenticated', exp, email: USER.email }) + '.sig'
const SESSION = { access_token: JWT, token_type: 'bearer', expires_in: 36000, expires_at: exp, refresh_token: 'demo-refresh', user: USER }

function val(v) { if (v === 'null') return null; if (v === 'true') return true; if (v === 'false') return false; return v }
function test(row, col, expr) {
  const i = expr.indexOf('.'); let op = expr.slice(0, i), arg = expr.slice(i + 1), not = false
  if (op === 'not') { not = true; const j = arg.indexOf('.'); op = arg.slice(0, j); arg = arg.slice(j + 1) }
  const x = row[col]; let r
  const cmp = (a, b) => (typeof a === 'number' || (a !== null && !isNaN(a) && !isNaN(b) && a !== '' && b !== '')) ? Number(a) - Number(b) : String(a).localeCompare(String(b))
  switch (op) {
    case 'eq': r = String(x) === String(val(arg)) || x === val(arg); break
    case 'neq': r = String(x) !== String(val(arg)); break
    case 'gt': r = x != null && cmp(x, arg) > 0; break
    case 'gte': r = x != null && cmp(x, arg) >= 0; break
    case 'lt': r = x != null && cmp(x, arg) < 0; break
    case 'lte': r = x != null && cmp(x, arg) <= 0; break
    case 'is': r = arg === 'null' ? x == null : x === val(arg); break
    case 'in': { const list = arg.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, '')); r = list.includes(String(x)); break }
    case 'like': case 'ilike': { const re = new RegExp('^' + arg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/%/g, '.*') + '$', op === 'ilike' ? 'i' : ''); r = re.test(String(x ?? '')); break }
    default: r = true
  }
  return not ? !r : r
}
// a life promo running today, for the memo at the top of the dashboards
const LIFE_PROMO = () => { const d = new Date(), iso = (x) => x.toISOString().slice(0, 10)
  return { today: iso(d), written: 6, promo: { name: 'Year-End Life Promo', headline: 'One policy. Bigger payouts.', from: iso(new Date(d - 3 * 864e5)), to: iso(new Date(+d + 40 * 864e5)), baseline: 31, baselineAsOf: iso(new Date(d - 3 * 864e5)), goal: 70, avgPremium: 835,
    tiers: [{ after: 0, rate: 0.25, label: 'Starting rate' }, { after: 40, rate: 0.3, label: 'After 40 team I&P' }, { after: 50, rate: 0.35, label: 'After 50 team I&P' }], note: 'Payout on eligible first-year annual premium; not on low-commission IUL excess. Tier changes are prospective.' } } }
export async function install(page, log = () => {}) {
  // the original screens load supabase-js from a CDN, which this sandbox can't reach: serve the installed copy
  await page.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2**', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(createRequire(import.meta.url).resolve('@supabase/supabase-js/dist/umd/supabase.js'), 'utf8') }))
  await page.route('https://sikgwlhwsezrhiylfmnx.supabase.co/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method()
    const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...headers }, body: JSON.stringify(body) })
    if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
    if (p.startsWith('/auth/v1/token')) return json(SESSION)
    if (p.startsWith('/auth/v1/user')) return json(USER)
    if (p.startsWith('/auth/v1/logout')) return route.fulfill({ status: 204 })
    if (p === '/functions/v1/platform-admin') { const body = JSON.parse(req.postData() || '{}'); log('fn platform-admin ' + body.action)
      if (body.action === 'list') return json({ agencies: [...DB.agencies, { id: 'x', slug: 'ironwood', name: 'Ironwood Insurance Agency', short_name: 'Ironwood', is_demo: false, agencyzoom_sync: true, created_at: '2026-09-25T00:00:00Z' }].map((a) => ({ ...a, created_at: a.created_at || '2026-09-25T00:00:00Z', staff: a.slug === 'ironwood' ? 5 : 1, owners: [{ name: a.slug === 'ironwood' ? 'Owner' : 'Alex Morgan', email: a.slug === 'ironwood' ? 'owner@example.com' : 'demo@declara.app' }] })) })
      return json({ ok: true, agency: { id: 'new', slug: 'harbor', name: body.name } }) }
    if (p.startsWith('/functions/v1/')) { log('fn ' + p); return json({ error: 'Not available in the offline preview' }, 200) }
    if (p === '/rest/v1/rpc/life_promo_status') return json(LIFE_PROMO()) // so the dashboards' promo memo is laid out too
    if (p.startsWith('/rest/v1/rpc/')) { log('rpc ' + p); return json(null) }
    if (p.startsWith('/storage/')) return json({ error: 'offline' }, 404)
    if (p.startsWith('/rest/v1/')) {
      const table = p.slice(9)
      if (table === 'app_store' && m === 'POST') {
        const body = [].concat(JSON.parse(req.postData() || '[]'))
        for (const r of body) { DB.app_store = DB.app_store.filter((x) => x.key !== r.key); DB.app_store.push(r) }
        log('POST app_store ' + body.map((r) => r.key).join(',')); return json([], 201)
      }
      if (table === 'app_store' && m === 'DELETE') {
        const f = [...u.searchParams]; DB.app_store = DB.app_store.filter((r) => !f.every(([k, v]) => test(r, k, v)))
        return route.fulfill({ status: 204 })
      }
      if (m !== 'GET' && m !== 'HEAD') { log(m + ' ' + table); return m === 'DELETE' ? route.fulfill({ status: 204 }) : json([], 201) }
      let rows = (DB[table] || []).slice(); if (!DB[table]) log('missing table ' + table)
      let order = null, limit = null, offset = 0, select = '*'
      for (const [k, v] of u.searchParams) {
        if (k === 'select') select = v; else if (k === 'order') order = v; else if (k === 'limit') limit = +v; else if (k === 'offset') offset = +v
        else if (k === 'or' || k === 'and') {} else rows = rows.filter((r) => test(r, k, v))
      }
      if (order) for (const part of order.split(',').reverse()) { const [c, dir] = part.split('.'); rows.sort((a, b) => { const x = a[c], y = b[c]; const d = x == null ? 1 : y == null ? -1 : (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))); return dir === 'desc' ? -d : d }) }
      const rng = req.headers()['range']; if (rng) { const [a, b] = rng.split('-').map(Number); offset = a; limit = b - a + 1 }
      const total = rows.length; rows = rows.slice(offset, limit != null ? offset + limit : undefined)
      if (/agency:agencies/.test(select)) { const ag = DB.agencies[0]; rows = rows.map((r) => ({ ...r, agency: { name: ag.name, short_name: ag.short_name, is_demo: ag.is_demo, agencyzoom_sync: ag.agencyzoom_sync } })) }
      const accept = req.headers()['accept'] || ''
      if (accept.includes('vnd.pgrst.object')) return rows.length === 1 ? json(rows[0]) : json({ code: 'PGRST116', message: 'no rows', details: '', hint: null }, 406)
      return json(rows, 200, { 'content-range': `${offset}-${offset + rows.length - 1}/${total}` })
    }
    log('unhandled ' + m + ' ' + p); return json({}, 404)
  })
}
