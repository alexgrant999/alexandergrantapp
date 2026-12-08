import { afterEach, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { getCalendarBusy, readCalendarBusy, readFreeBusy } from '@/lib/services/google-calendar'

const CALENDAR = 'alex@example.com'
const ENV_KEYS = ['GOOGLE_CALENDAR_ID', 'GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY'] as const
const BUSY = { start: '2026-12-10T15:00:00Z', end: '2026-12-10T16:00:00Z' }

describe('readFreeBusy', () => {
  test('the busy periods of the named calendar, as dates', () => {
    const blocks = readFreeBusy({ calendars: { [CALENDAR]: { busy: [BUSY] } } }, CALENDAR)
    assert.deepEqual(blocks, [{ startsAt: new Date(BUSY.start), endsAt: new Date(BUSY.end) }])
  })
  test('a calendar with nothing on it is an empty list, not an error', () => {
    assert.deepEqual(readFreeBusy({ calendars: { [CALENDAR]: {} } }, CALENDAR), [])
    assert.deepEqual(readFreeBusy({ calendars: { [CALENDAR]: { busy: [] } } }, CALENDAR), [])
  })
  test('periods that are not dates, or end before they start, are dropped', () => {
    const blocks = readFreeBusy({ calendars: { [CALENDAR]: { busy: [{ start: 'soon', end: BUSY.end }, { start: BUSY.end, end: BUSY.start }, BUSY] } } }, CALENDAR)
    assert.equal(blocks.length, 1)
  })
  test('a response with no calendar in it throws, so it is never read as free', () => {
    assert.throws(() => readFreeBusy({}, CALENDAR))
    assert.throws(() => readFreeBusy({ calendars: {} }, CALENDAR))
  })
  test('a calendar that reports an error throws', () => {
    assert.throws(() => readFreeBusy({ calendars: { [CALENDAR]: { errors: [{ reason: 'notFound' }], busy: [] } } }, CALENDAR), /notFound/)
  })
  test('a body of the wrong shape throws', () => {
    assert.throws(() => readFreeBusy({ calendars: { [CALENDAR]: { busy: 'none' } } }, CALENDAR))
    assert.throws(() => readFreeBusy(null, CALENDAR))
  })
})

describe('readCalendarBusy', () => {
  const realFetch = globalThis.fetch
  const saved = new Map<string, string | undefined>()
  let freeBusyCalls = 0
  let freeBusy: () => Response = () => Response.json({})
  // Each test asks for its own range, so no test reads another's cached answer.
  let hour = 0
  const range = () => {
    hour += 1
    return [new Date(Date.UTC(2026, 11, 1, hour)), new Date(Date.UTC(2026, 11, 20, hour))] as const
  }

  beforeEach(() => {
    for (const key of ENV_KEYS) saved.set(key, process.env[key])
    process.env.GOOGLE_CALENDAR_ID = CALENDAR
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = 'robot@example.iam.gserviceaccount.com'
    process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = crypto
      .generateKeyPairSync('rsa', { modulusLength: 2048 })
      .privateKey.export({ type: 'pkcs8', format: 'pem' })
      .toString()
    freeBusyCalls = 0
    globalThis.fetch = async input => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.includes('oauth2')) return Response.json({ access_token: 'token', expires_in: 3600 })
      freeBusyCalls += 1
      return freeBusy()
    }
  })

  afterEach(() => {
    globalThis.fetch = realFetch
    for (const key of ENV_KEYS) {
      const value = saved.get(key)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  test('no calendar set up: an empty calendar, and Google is never asked', async () => {
    delete process.env.GOOGLE_CALENDAR_ID
    assert.deepEqual(await readCalendarBusy(...range()), { ok: true, blocks: [] })
    assert.equal(freeBusyCalls, 0)
  })

  test('a lookup that works gives the busy blocks', async () => {
    freeBusy = () => Response.json({ calendars: { [CALENDAR]: { busy: [BUSY] } } })
    assert.deepEqual(await readCalendarBusy(...range()), { ok: true, blocks: [{ startsAt: new Date(BUSY.start), endsAt: new Date(BUSY.end) }] })
  })

  test('a lookup Google refuses is a failure, not a free calendar', async () => {
    freeBusy = () => new Response('backend error', { status: 503 })
    assert.deepEqual(await readCalendarBusy(...range()), { ok: false })
  })

  test('a lookup that throws is a failure', async () => {
    freeBusy = () => {
      throw new Error('network down')
    }
    assert.deepEqual(await readCalendarBusy(...range()), { ok: false })
  })

  test('a calendar level error is a failure', async () => {
    freeBusy = () => Response.json({ calendars: { [CALENDAR]: { errors: [{ reason: 'notFound' }] } } })
    assert.deepEqual(await readCalendarBusy(...range()), { ok: false })
  })

  test('the answer is cached for the range, failures included', async () => {
    const [from, to] = range()
    freeBusy = () => new Response('backend error', { status: 503 })
    assert.deepEqual(await readCalendarBusy(from, to), { ok: false })
    freeBusy = () => Response.json({ calendars: { [CALENDAR]: { busy: [] } } })
    assert.deepEqual(await readCalendarBusy(from, to), { ok: false })
    assert.equal(freeBusyCalls, 1)
  })

  test('fresh asks Google again, so a cached failure does not stand at confirmation', async () => {
    const [from, to] = range()
    freeBusy = () => new Response('backend error', { status: 503 })
    assert.deepEqual(await readCalendarBusy(from, to), { ok: false })
    freeBusy = () => Response.json({ calendars: { [CALENDAR]: { busy: [BUSY] } } })
    const again = await readCalendarBusy(from, to, { fresh: true })
    assert.equal(again.ok, true)
    assert.equal(freeBusyCalls, 2)
    // And the fresh answer is what later page views read.
    assert.equal((await readCalendarBusy(from, to)).ok, true)
    assert.equal(freeBusyCalls, 2)
  })

  test('fresh sees an event added since the cached answer', async () => {
    const [from, to] = range()
    freeBusy = () => Response.json({ calendars: { [CALENDAR]: { busy: [] } } })
    assert.deepEqual(await readCalendarBusy(from, to), { ok: true, blocks: [] })
    freeBusy = () => Response.json({ calendars: { [CALENDAR]: { busy: [BUSY] } } })
    const again = await readCalendarBusy(from, to, { fresh: true })
    assert.equal(again.ok && again.blocks.length, 1)
  })

  test('getCalendarBusy, for views that only shade with it, reads a failure as no busy time', async () => {
    freeBusy = () => new Response('backend error', { status: 503 })
    assert.deepEqual(await getCalendarBusy(...range()), [])
  })
})
