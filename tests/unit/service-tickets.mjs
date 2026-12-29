// The Critical Alerts rules: which AgencyZoom tickets are alerts, and which outcomes count as confirmed.
// Every client here is made up; the category, pipeline and resolution names are the ones set up in AgencyZoom.
import test from 'node:test'
import assert from 'node:assert/strict'
import { alertOf, clean, outcomeOf, ticketRow } from '../../supabase/functions/agencyzoom-tickets/map.js'
import { createServer } from 'vite'

// the app's own module, loaded the way the app builds it
const vite = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } })
const { dueState, lastHuddle, summarize } = await vite.ssrLoadModule('/src/lib/serviceTickets.ts')
test.after(() => vite.close())

test('category', () => {
  for (const [want, category, subject, pipeline, stage] of [
    ['NonPay Pending Cancel', 'Service: Pending Cancellation', 'Home'], ['NonPay Pending Cancel', '1 pay', '$400.00 due 05/01', 'Late Payments', 'Late Payment'],
    ['Expired/Cancelled', '1 pay', '$400.00 due 05/01', 'Late Payments', 'Canceled/Reinstate'], ['Missing Documents', 'missing the proof of insurance', 'Due 10/23', 'Missing Documents'],
    ['Underwriting', 'Inspections', 'Trees need trimming', 'Inspections'], ['Underwriting', 'General', 'Underwriting memo'], ['Retention/Non-Renewal', 'Personal NON Renewal', 'Home'],
    ['Retention/Non-Renewal', 'Personal Renewal', 'Non-renewal notice'], ['Invalid Payment', '1 pay', 'Payment returned NSF', 'Late Payments'], ['Earned Premium Due', 'General', 'Earned premium due $88'],
    ['Expired/Cancelled', 'General', 'Policy expired 12/1'], ['Invalid Payment', 'Invalid Payment', 'anything'], ['Other Critical Alert', 'General', 'APEX: see alert'],
    [null, 'Personal Renewal', 'Home Renewal', 'Service Pipeline'], [null, 'Renewals: Personal', 'Renewal for the Month of May'], [null, 'Service: Client Cancelling', 'Client cancelled auto'],
    [null, 'Personal Policy Change', 'Add a car'], [null, 'Home Claim', 'Water damage', 'Claims'], [null, 'Service: COI', 'COI for landlord'],
  ]) assert.equal(alertOf({ category, subject, pipeline, stage }), want, `${category} / ${subject}`)
})

// Dec 24, 2026: urgent work filed under everyday categories never reached the board. Clients here are made up.
test('urgent tickets are alerts whatever category they were filed under', () => {
  const pipeline = 'Service Pipeline', stage = 'In Progress'
  const of = (o) => alertOf({ pipeline, stage, ...o })
  assert.equal(of({ category: 'General', subject: 'Bind vacant policy eff. 12/25', priority: 'Urgent', description: '50% minimum earned premium' }), 'Other Critical Alert')
  assert.equal(of({ category: 'Service: COI', subject: "File workers' comp cert (license blocked)", priority: 'Urgent' }), 'Other Critical Alert')
  assert.equal(of({ category: 'General', subject: 'Fix effective date', priority: 'Urgent Agency Mistake' }), 'Other Critical Alert')
  assert.equal(of({ category: 'General', subject: 'Agent action needed', priority: 'High', description: 'APEX critical alert: agent action needed' }), 'Other Critical Alert')
  // urgent never hides the real category
  assert.equal(of({ category: 'Service: Carrier Request', subject: 'Missing Documents - Home', priority: 'Urgent' }), 'Missing Documents')
  // everyday work stays out, even when its notes mention APEX
  assert.equal(of({ category: 'Personal Renewal', subject: 'Umbrella renewal review', priority: 'Medium', description: 'Verify in APEX that it is scheduled' }), null)
  assert.equal(of({ category: 'Personal Policy Change', subject: 'Trust name change', priority: 'Medium' }), null)
  // and the whole way through, from AgencyZoom's ids
  const look = { categories: new Map([['1', 'General']]), resolutions: new Map(), priorities: new Map([['41897', 'Urgent']]), employees: new Map(), stages: new Map() }
  assert.equal(ticketRow({ id: 1, status: 1, name: 'Test Client', categoryId: 1, priorityId: 41897, subject: 'Bind policy', workflowName: pipeline }, look).alert_category, 'Other Critical Alert')
})

test('confirmed outcomes are results, not attempts', () => {
  const closed = (text, resolution = 'Completed') => outcomeOf({ closed: true, resolution, text }).confirmed
  for (const ok of ['pmt made with visa over the phone', 'carrier approved 04/16 - non renewal was removed', 'Left voicemail, then payment collected', 'Signed form received', 'Client moved to another agency']) assert.equal(closed(ok), true, ok)
  for (const no of ['left voicemail', 'LVM', 'emailed client', 'Called, no answer', 'payment not received', 'client will pay Friday', 'waiting for documents to be received', 'done', null]) assert.equal(closed(no), false, String(no))
  assert.equal(closed(null, 'Shot Clock Expired'), false)
  assert.equal(closed('payment collected', 'Unable to complete'), false)
  assert.equal(closed(null, 'Renewal: Accepted'), true)
  assert.equal(outcomeOf({ closed: false, text: 'left message' }).confirmed, false)
  assert.equal(outcomeOf({ closed: false, text: 'Payment received' }).confirmed, true)
})

test('a ticket row', () => {
  const look = { categories: new Map([['91478', '1 pay']]), resolutions: new Map(), priorities: new Map([['41897', 'Urgent']]), employees: new Map([['7', { name: 'Rhon F', active: true }]]), stages: new Map([['1', { name: 'Late Payment', pipeline: 'Late Payments', first: true }]]) }
  const r = ticketRow({ id: 5, csr: 7, name: 'Test Client', status: 1, categoryId: 91478, categoryName: null, priorityId: 41897, workflowStageId: 1, workflowName: 'Late Payments', dueDate: '2026-12-24', createDate: '2026-12-22 05:30:00', serviceDesc: 'Call&nbsp;<b>client</b>', householdId: 9,
    customFields: [{ fieldName: 'Late Payment $ Due', fieldValue: ['2,158.88'] }, { fieldName: 'Next Step', fieldValue: ['Take payment'] }] }, look)
  assert.deepEqual([r.status, r.owner, r.alert_category, r.amount_due, r.next_step, r.description, r.due_date, r.opened_at, r.priority], ['New', 'Rhon F', 'NonPay Pending Cancel', 2158.88, 'Take payment', 'Call client', '2026-12-24', '2026-12-22T05:30:00.000Z', 'Urgent'])
  assert.equal(clean('paid 4111 1111 1111 1111 ok'), 'paid card ending 1111 ok')
  assert.equal(clean('policy 7654321098'), 'policy 7654321098')
})

test('due dates and the huddle window', () => {
  assert.equal(lastHuddle('2026-12-22'), '2026-12-21T18:00:00.000Z')
  assert.equal(lastHuddle('2026-12-21'), '2026-12-18T18:00:00.000Z') // Monday looks back to Friday
  assert.equal(lastHuddle('2026-07-08'), '2026-07-07T17:00:00.000Z') // daylight time
  const t = (o) => ({ alert_category: 'Underwriting', status: 'New', ...o }), today = '2026-12-22'
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-29', '2026-12-30', null].map((due_date) => dueState(t({ due_date }), today)), ['over', 'soon', 'soon', null, null])
  const s = summarize([t({ due_date: '2026-12-01' }), t({ status: 'In Progress' }), t({ status: 'Resolved', resolved_at: '2026-12-21T18:00:00+00:00', outcome_confirmed: true }), t({ status: 'Resolved', resolved_at: '2026-12-21T19:00:00+00:00', outcome_confirmed: false }), t({ status: 'Resolved', resolved_at: '2026-12-21T17:59:00+00:00', outcome_confirmed: true })], today, lastHuddle(today))
  assert.deepEqual([s.open.length, s.working, s.over, s.soon, s.confirmed, s.unconfirmed], [2, 1, 1, 0, 1, 1])
})
