// The producer folio goals: selling days, the even pace, ahead/behind, what's needed a day, and who's off the live boards.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } })
const { folioTrack, paceStatus } = await vite.ssrLoadModule('/src/lib/folioPace.ts')
const { isProducer, offOn } = await vite.ssrLoadModule('/src/lib/producers.ts')
test.after(() => vite.close())
const F = ['2026-12-18', '2027-01-20']

test('selling days: weekdays less Christmas and New Year’s Day, today counted as gone and as left', () => {
  const t = folioTrack(12000, [], ...F, '2026-12-29')
  assert.deepEqual([t.days, t.dayNo, t.left], [22, 7, 16])
  assert.equal(t.series.some((d) => d.day === '2026-12-25' || d.day === '2027-01-01' || d.day === '2026-12-19'), false)
})
test('pace, attainment and the daily need', () => {
  const t = folioTrack(11000, [{ day: '2026-12-22', premium: 4000 }, { day: '2026-12-22', premium: 500 }, { day: '2026-12-17', premium: 9999 }, { day: '2026-12-30', premium: 9999 }], ...F, '2026-12-29')
  assert.equal(t.actual, 4500); assert.equal(t.expected, 3500); assert.equal(t.diff, 1000); assert.equal(t.status, 'good')
  assert.equal(t.perDay, 6500 / 16); assert.equal(Math.round(t.attained), 41)
  assert.equal(t.series.find((d) => d.day === '2026-12-21').status, 'bad')
})
test('a weekend sale counts; the goal reached needs nothing; a finished folio has no daily need', () => {
  const t = folioTrack(1000, [{ day: '2026-12-19', premium: 1000 }], ...F, '2026-12-21')
  assert.equal(t.actual, 1000); assert.equal(t.perDay, 0); assert.ok(t.series.some((d) => d.day === '2026-12-19'))
  assert.equal(folioTrack(1000, [], ...F, '2027-01-21').perDay, null)
  assert.equal(folioTrack(1000, [], ...F, '2027-01-20').perDay, 1000)
})
test('status bands', () => { assert.deepEqual([paceStatus(100, 100), paceStatus(85, 100), paceStatus(84, 100)], ['good', 'warn', 'bad']) })
test('out of production from a date on, by name', () => {
  const s = [{ name: 'Robin Former', folio_goal: null, active: false, inactive_from: '2026-12-18' }, { name: 'Pat Current', folio_goal: 1, active: true, inactive_from: null }]
  assert.equal(offOn(s, 'robin  former', '2026-12-18'), true); assert.equal(offOn(s, 'Robin', '2026-12-20'), true)
  assert.equal(offOn(s, 'Robin Former', '2026-12-17'), false); assert.equal(offOn(s, 'Robin Other', '2026-12-20'), false); assert.equal(offOn(s, 'Pat Current', '2026-12-20'), false)
  assert.equal(isProducer(null, 'Pat Current'), false)
})
