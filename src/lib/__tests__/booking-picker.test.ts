import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { monthWeeks, resolveSteps, soonestSlots, zoneDate } from '@/components/booking/format'

const NY = 'America/New_York'
const SYDNEY = 'Australia/Sydney'
const slot = (startsAt: string) => ({ startsAt, endsAt: new Date(new Date(startsAt).getTime() + 15 * 60_000).toISOString() })
const daysOf = (times: string[], zone: string) => resolveSteps(times.map(slot), zone).days

describe('monthWeeks', () => {
  test('the last week of a month is the only row left', () => {
    assert.deepEqual(monthWeeks('2026-12', '2026-12-28'), [
      ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'],
    ])
  })
  test('a week stays through its Saturday and goes on the Sunday', () => {
    assert.equal(monthWeeks('2026-12', '2026-12-26')[0][0], '2026-12-20')
    assert.equal(monthWeeks('2026-12', '2026-12-27')[0][0], '2026-12-27')
  })
  test('the next month keeps every row, with the shared week first', () => {
    const weeks = monthWeeks('2027-01', '2026-12-31')
    assert.equal(weeks.length, 6)
    assert.equal(weeks[0][0], '2026-12-27')
    assert.equal(weeks[5][6], '2027-02-06')
  })
  test('today on the visitor’s clock decides, not New York’s', () => {
    const now = '2026-12-27T01:00:00.000Z'
    assert.equal(monthWeeks('2026-12', zoneDate(now, NY))[0][0], '2026-12-20')
    assert.equal(monthWeeks('2026-12', zoneDate(now, SYDNEY))[0][0], '2026-12-27')
  })
})

describe('soonestSlots', () => {
  test('two times a day over the first three open days, across a month change', () => {
    const days = daysOf(['30', '31'].flatMap(d => [`2026-12-${d}T15:00:00.000Z`, `2026-12-${d}T15:30:00.000Z`, `2026-12-${d}T16:00:00.000Z`]).concat('2027-01-04T15:00:00.000Z', '2027-01-05T15:00:00.000Z'), NY)
    assert.deepEqual(soonestSlots(days), [
      { day: '2026-12-30', startsAt: '2026-12-30T15:00:00.000Z' },
      { day: '2026-12-30', startsAt: '2026-12-30T15:30:00.000Z' },
      { day: '2026-12-31', startsAt: '2026-12-31T15:00:00.000Z' },
      { day: '2026-12-31', startsAt: '2026-12-31T15:30:00.000Z' },
      { day: '2027-01-04', startsAt: '2027-01-04T15:00:00.000Z' },
    ])
  })
  test('the day is the visitor’s, where it differs from New York', () => {
    const times = ['2026-12-28T15:00:00.000Z', '2026-12-28T20:30:00.000Z']
    assert.deepEqual(soonestSlots(daysOf(times, NY)).map(s => s.day), ['2026-12-28', '2026-12-28'])
    assert.deepEqual(soonestSlots(daysOf(times, SYDNEY)).map(s => s.day), ['2026-12-29', '2026-12-29'])
  })
  test('a single open slot, and none', () => {
    assert.deepEqual(soonestSlots(daysOf(['2026-12-28T15:00:00.000Z'], NY)), [{ day: '2026-12-28', startsAt: '2026-12-28T15:00:00.000Z' }])
    assert.deepEqual(soonestSlots([]), [])
  })
})
