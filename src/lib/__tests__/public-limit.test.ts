import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { capInput, clientIp, decideLimit, hashIp, INPUT_MAX_CHARS, LIMITS, type LimitCounts, type PublicKind } from '@/lib/services/public-limit'

const KINDS: PublicKind[] = ['ask', 'site_report', 'site_report_lead', 'enquiry']

describe('limits', () => {
  test('the starting values', () => {
    assert.deepEqual(LIMITS, {
      ask: { perIpPerHour: 20, perIpPerDay: 40, perDay: 400 },
      site_report: { perIpPerHour: 5, perIpPerDay: 10, perDay: 100 },
      site_report_lead: { perIpPerHour: 3, perIpPerDay: 5, perDay: 30 },
      enquiry: { perIpPerHour: 3, perIpPerDay: 5, perDay: 40 },
    })
  })
  test('one visitor at their daily cap cannot reach the overall brake', () => {
    for (const kind of KINDS) assert.ok(LIMITS[kind].perIpPerDay < LIMITS[kind].perDay, kind)
  })
})

describe('decideLimit', () => {
  for (const kind of KINDS) {
    const { perIpPerHour, perIpPerDay, perDay } = LIMITS[kind]
    const cases: [string, LimitCounts, ReturnType<typeof decideLimit>][] = [
      ['nothing yet', { byIpLastHour: 0, byIpLastDay: 0, overallLastDay: 0 }, { ok: true }],
      ['one under every limit', { byIpLastHour: perIpPerHour - 1, byIpLastDay: perIpPerDay - 1, overallLastDay: perDay - 1 }, { ok: true }],
      ['at the hourly visitor limit', { byIpLastHour: perIpPerHour, byIpLastDay: perIpPerHour, overallLastDay: 0 }, { ok: false, reason: 'rate_limited' }],
      ['at the daily visitor cap, quiet this hour', { byIpLastHour: 0, byIpLastDay: perIpPerDay, overallLastDay: perIpPerDay }, { ok: false, reason: 'rate_limited' }],
      ['past the daily visitor cap', { byIpLastHour: 1, byIpLastDay: perIpPerDay + 3, overallLastDay: perIpPerDay + 3 }, { ok: false, reason: 'rate_limited' }],
      ['at the overall brake', { byIpLastHour: 0, byIpLastDay: 0, overallLastDay: perDay }, { ok: false, reason: 'paused' }],
      ['past the overall brake', { byIpLastHour: 0, byIpLastDay: 0, overallLastDay: perDay + 50 }, { ok: false, reason: 'paused' }],
      ['over everything: the visitor is told to wait', { byIpLastHour: perIpPerHour + 1, byIpLastDay: perIpPerDay + 1, overallLastDay: perDay + 1 }, { ok: false, reason: 'rate_limited' }],
      ['over their daily cap and the brake: still told to wait', { byIpLastHour: 0, byIpLastDay: perIpPerDay, overallLastDay: perDay }, { ok: false, reason: 'rate_limited' }],
    ]
    for (const [name, counts, expected] of cases) {
      test(`${kind}: ${name}`, () => assert.deepEqual(decideLimit(kind, counts), expected))
    }
  }

  test('limits are per kind', () => {
    assert.deepEqual(decideLimit('ask', { byIpLastHour: 5, byIpLastDay: 10, overallLastDay: 0 }), { ok: true })
    assert.deepEqual(decideLimit('site_report', { byIpLastHour: 0, byIpLastDay: 10, overallLastDay: 0 }), { ok: false, reason: 'rate_limited' })
    assert.deepEqual(decideLimit('site_report_lead', { byIpLastHour: 0, byIpLastDay: 5, overallLastDay: 0 }), { ok: false, reason: 'rate_limited' })
  })
})

describe('hashIp', () => {
  test('matches the booking hash, so one visitor lines up across tables', () => {
    process.env.SESSION_SECRET = 'test-secret'
    const expected = crypto.createHmac('sha256', 'test-secret').update('ip:203.0.113.7').digest('hex').slice(0, 32)
    assert.equal(hashIp('203.0.113.7'), expected)
  })

  test('null without an address, and different for different addresses', () => {
    assert.equal(hashIp(null), null)
    assert.equal(hashIp(''), null)
    assert.notEqual(hashIp('203.0.113.7'), hashIp('203.0.113.8'))
    assert.match(hashIp('203.0.113.7') ?? '', /^[0-9a-f]{32}$/)
  })
})

describe('clientIp', () => {
  const headers = (init: Record<string, string>) => new Headers(init)

  test("Vercel's header wins", () => {
    assert.equal(clientIp(headers({ 'x-vercel-forwarded-for': ' 1.1.1.1 ', 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '3.3.3.3' })), '1.1.1.1')
  })
  test('then x-real-ip', () => {
    assert.equal(clientIp(headers({ 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '3.3.3.3' })), '2.2.2.2')
  })
  test('then only the last x-forwarded-for entry, which the client cannot set', () => {
    assert.equal(clientIp(headers({ 'x-forwarded-for': '6.6.6.6, 7.7.7.7, 4.4.4.4' })), '4.4.4.4')
  })
  test('null with none', () => {
    assert.equal(clientIp(headers({})), null)
  })
})

describe('capInput', () => {
  test(`keeps at most ${INPUT_MAX_CHARS} characters without splitting one`, () => {
    const capped = capInput('\u{1F600}'.repeat(1500))
    assert.equal(Array.from(capped).length, INPUT_MAX_CHARS)
    assert.equal(capped, '\u{1F600}'.repeat(INPUT_MAX_CHARS))
  })
  test('drops NUL and repairs a lone surrogate, which Postgres would refuse', () => {
    assert.equal(capInput('a\u0000b'), 'ab')
    assert.equal(capInput('x\ud800y'), 'x�y')
  })
  test('leaves short input alone', () => {
    assert.equal(capInput('example.com'), 'example.com')
  })
})
