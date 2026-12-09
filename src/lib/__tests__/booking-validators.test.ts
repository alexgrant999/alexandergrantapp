import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { bookCallSchema, readReportRef } from '@/lib/validators/booking'

describe('readReportRef', () => {
  test('a PublicRequest id passes through', () => {
    assert.equal(readReportRef('cmf3k2p9x0001l704abcd1234'), 'cmf3k2p9x0001l704abcd1234')
    assert.equal(readReportRef('  cmf3k2p9x0001l704abcd1234 '), 'cmf3k2p9x0001l704abcd1234')
    assert.equal(readReportRef('a'.repeat(20)), 'a'.repeat(20))
    assert.equal(readReportRef('a'.repeat(40)), 'a'.repeat(40))
  })
  test('anything else is null', () => {
    const bad = [undefined, '', 'a'.repeat(19), 'a'.repeat(41), 'CMF3K2P9X0001L704ABCD1234', 'cmf3k2p9x0001l704abcd-234', 'cmf3k2p9x0001l704abcd 1234', '../dashboard/leads/aaaaaaaaaaaa', "cmf3k2p9x0001l704abcd1234' or 1=1"]
    for (const value of bad) assert.equal(readReportRef(value), null, String(value))
  })
})

describe('bookCallSchema report', () => {
  const form = { name: 'Sam', email: 'sam@example.com', business: 'Sam’s Studio', need: '', startsAt: '2026-12-10T15:00:00.000Z', timezone: 'America/New_York', website: '', startedAt: '1' }

  test('a well formed report id is kept', () => {
    assert.equal(bookCallSchema.parse({ ...form, report: 'cmf3k2p9x0001l704abcd1234' }).report, 'cmf3k2p9x0001l704abcd1234')
  })
  test('a missing, empty or malformed one is dropped without failing the form', () => {
    for (const report of [undefined, '', 'nope', 'A'.repeat(25)]) {
      const parsed = bookCallSchema.safeParse({ ...form, report })
      assert.equal(parsed.success, true)
      assert.equal(parsed.data?.report, undefined)
    }
  })
})
