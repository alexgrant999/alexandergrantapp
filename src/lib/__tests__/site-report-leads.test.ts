import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { DASHES } from '@/lib/services/ask'
import { parseLeadInput } from '@/lib/services/leads'
import { buildReportEmail } from '@/lib/services/site-report'
import { decideLead, LEAD_ERRORS, leadInputLine, REPORT_EMAILS_PER_RECIPIENT_PER_DAY } from '@/lib/services/site-report-leads'
import {
  LEAD_INVALID,
  parseSiteReportLeadRequest,
  parseSiteReportNotify,
  parseSiteReportRun,
  SITE_URL_INVALID,
  type ReportFinding,
  type SiteReport,
} from '@/lib/validators/site-report'

const ANY_DASH = new RegExp(`[${DASHES}]`)
const UUID = '3b241101-e2bb-4255-8caf-4136c566a962'
const REF = 'cm4x7k2q90000abcd1234efgh'

describe('parseSiteReportRun', () => {
  test('keeps a uuid clientRef', () => {
    assert.deepEqual(parseSiteReportRun({ url: 'yourshop.com', clientRef: UUID }), { ok: true, data: { url: 'https://yourshop.com/', clientRef: UUID } })
  })
  test('a missing or malformed clientRef is dropped, never a reason to refuse the report', () => {
    for (const clientRef of [undefined, null, '', 'not-a-uuid', 42, { a: 1 }, `${UUID}x`]) {
      assert.deepEqual(parseSiteReportRun({ url: 'yourshop.com', clientRef }), { ok: true, data: { url: 'https://yourshop.com/', clientRef: null } }, String(clientRef))
    }
  })
  test('a bad address still reads as SITE_URL_INVALID', () => {
    assert.deepEqual(parseSiteReportRun({ url: 'localhost', clientRef: UUID }), { ok: false, error: SITE_URL_INVALID })
    assert.deepEqual(parseSiteReportRun(null), { ok: false, error: SITE_URL_INVALID })
  })
})

describe('parseSiteReportLeadRequest', () => {
  test('keeps a well formed ref beside the email and name', () => {
    assert.deepEqual(parseSiteReportLeadRequest({ email: ' Owner@Shop.com ', name: ' Sam ', ref: REF }), { ok: true, data: { email: 'owner@shop.com', name: 'Sam', ref: REF } })
  })
  test('a missing or malformed ref is dropped, so the report is still emailed', () => {
    for (const ref of [undefined, null, '', 'UPPER0000000000000000000', 'short', 'x'.repeat(41), "cm4x' OR 1=1 --", 7]) {
      const parsed = parseSiteReportLeadRequest({ email: 'a@b.co', ref })
      assert.ok(parsed.ok, String(ref))
      assert.equal(parsed.data.ref, null, String(ref))
    }
  })
  test('a bad email is still refused', () => {
    assert.deepEqual(parseSiteReportLeadRequest({ email: 'nope', ref: REF }), { ok: false, error: LEAD_INVALID })
  })
})

describe('parseSiteReportNotify', () => {
  test('email and clientRef', () => {
    assert.deepEqual(parseSiteReportNotify({ email: 'Owner@Shop.com', clientRef: UUID, company: '' }), {
      ok: true,
      data: { email: 'owner@shop.com', clientRef: UUID, company: '' },
    })
  })
  test('a malformed clientRef reads as null, so the route can answer as for a run it cannot find', () => {
    for (const clientRef of [undefined, 'abc', 12]) {
      const parsed = parseSiteReportNotify({ email: 'a@b.co', clientRef })
      assert.ok(parsed.ok)
      assert.equal(parsed.data.clientRef, null)
    }
  })
  test('a bad email is a 400, whatever the clientRef', () => {
    assert.deepEqual(parseSiteReportNotify({ email: 'nope', clientRef: UUID }), { ok: false, error: LEAD_INVALID })
  })
})

describe('leadInputLine', () => {
  test('the line the lead route has always logged', () => {
    assert.equal(leadInputLine('https://shop.com/', { email: 'a@b.co', name: 'Sam Lee' }), 'https://shop.com/ from Sam Lee <a@b.co>')
    assert.equal(leadInputLine('https://shop.com/', { email: 'a@b.co' }), 'https://shop.com/ from <a@b.co>')
  })
  test('the dashboard reads it back', () => {
    assert.deepEqual(parseLeadInput(leadInputLine('https://shop.com/a?b=1', { email: 'a@b.co', name: 'Sam Lee' })), { url: 'https://shop.com/a?b=1', name: 'Sam Lee', email: 'a@b.co' })
    assert.deepEqual(parseLeadInput(leadInputLine('https://shop.com/', { email: 'a@b.co' })), { url: 'https://shop.com/', name: null, email: 'a@b.co' })
  })
})

describe('decideLead', () => {
  const CAP = REPORT_EMAILS_PER_RECIPIENT_PER_DAY
  test('three report emails to one address a day', () => assert.equal(CAP, 3))

  const cases: [string, { id: string; status: string | null }[], number, ReturnType<typeof decideLead>][] = [
    ['nothing yet', [], 0, { kind: 'send', id: 'new' }],
    ['one under the cap, other reports', [], CAP - 1, { kind: 'send', id: 'new' }],
    ['at the cap, other reports', [], CAP, { kind: 'capped' }],
    ['past the cap', [], CAP + 4, { kind: 'capped' }],
    ['the same report already sent', [{ id: 'a', status: 'sent' }], 1, { kind: 'duplicate' }],
    ['the same report being sent right now (a double click)', [{ id: 'a', status: 'sending' }], 1, { kind: 'duplicate' }],
    ['the same report already sent, and the address at the cap: told it worked, not refused', [{ id: 'a', status: 'sent' }], CAP, { kind: 'duplicate' }],
    ['the same report waiting to be written: that row is sent, not a second one', [{ id: 'a', status: 'pending' }], 1, { kind: 'send', id: 'a' }],
    ['waiting and at the cap: the waiting row is already counted, so it still goes', [{ id: 'a', status: 'pending' }], CAP, { kind: 'send', id: 'a' }],
    ['one waiting and one sent: already sent wins', [{ id: 'a', status: 'pending' }, { id: 'b', status: 'sent' }], 2, { kind: 'duplicate' }],
    ['two waiting: the oldest is taken', [{ id: 'a', status: 'pending' }, { id: 'b', status: 'pending' }], 2, { kind: 'send', id: 'a' }],
  ]
  for (const [name, sameRun, toRecipient, expected] of cases) {
    test(name, () => assert.deepEqual(decideLead('new', sameRun, toRecipient), expected))
  }
})

describe('LEAD_ERRORS', () => {
  test('no dashes', () => assert.equal(ANY_DASH.test(Object.values(LEAD_ERRORS).join(' ')), false))
})

describe('the booking link in the report email', () => {
  const finding = (severity: ReportFinding['severity']): ReportFinding => ({ area: 'search', severity, title: `A ${severity} finding`, detail: 'Seen.', fix: 'Fix it.' })
  const report: SiteReport = {
    url: 'https://example.com/',
    host: 'example.com',
    fetchedAt: '2026-12-05T15:00:00.000Z',
    summary: 'Your page loads fast.',
    findings: [finding('high'), finding('medium'), finding('medium'), finding('low'), finding('low')],
    firstFix: 'Say what you sell.',
    working: [],
    setup: {
      checks: [],
      viaTagManager: false,
      also: [],
      help: [
        { title: 'Booking', detail: 'I build these.', href: '/custom-booking-software-for-studios' },
        { title: 'A call', detail: 'Talk it through.', href: '/book?source=site-report' },
      ],
    },
  }

  test('carries the run when there is one, in both bodies and in the help link to a call', () => {
    const email = buildReportEmail({ email: 'owner@shop.com' }, report, REF)
    const want = `/book?source=site-report-email&report=${REF}`
    assert.equal(email.text.split(want).length - 1, 2)
    assert.equal(email.html.split(want.replace('&', '&amp;')).length - 1, 2)
    assert.ok(email.text.includes('/custom-booking-software-for-studios'))
  })
  test('unchanged without one', () => {
    const email = buildReportEmail({ email: 'owner@shop.com' }, report)
    assert.equal(`${email.text}${email.html}`.includes('report='), false)
    assert.equal(email.text.split('/book?source=site-report-email').length - 1, 2)
  })
  test('the ref is encoded, so nothing rides into the link', () => {
    const email = buildReportEmail({ email: 'owner@shop.com' }, report, 'a&b="x"')
    assert.ok(email.text.includes('report=a%26b%3D%22x%22'))
  })
})
