import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { emailsByRun, enquiryStatus, leadContact, leadStatus, pageCount, pageHref, PAGE_SIZE, parseLeadInput, parsePageParam, parsePages, readStoredReport, runStatus } from '@/lib/services/leads'

describe('parseLeadInput', () => {
  test('name and email', () => {
    assert.deepEqual(parseLeadInput('https://example.com/ from Sam Lee <sam@example.com>'), { url: 'https://example.com/', name: 'Sam Lee', email: 'sam@example.com' })
  })
  test('email only', () => {
    assert.deepEqual(parseLeadInput('https://example.com/about from <sam@example.com>'), { url: 'https://example.com/about', name: null, email: 'sam@example.com' })
  })
  test('an address with " from " in its path', () => {
    assert.deepEqual(parseLeadInput('https://example.com/a from b from Sam <sam@example.com>'), { url: 'https://example.com/a from b', name: 'Sam', email: 'sam@example.com' })
  })
  test('a line cut off at the cap keeps the whole input as the address', () => {
    assert.deepEqual(parseLeadInput('https://example.com/ from Sam <sam@exa'), { url: 'https://example.com/ from Sam <sam@exa', name: null, email: null })
  })
})

describe('readStoredReport', () => {
  const report = {
    url: 'https://example.com/',
    host: 'example.com',
    fetchedAt: '2026-12-08T16:32:10.479Z',
    summary: 'A clear page.',
    findings: Array.from({ length: 6 }, (_, i) => ({ area: 'search', title: `Finding ${i}`, detail: 'Detail.', fix: 'Fix.', severity: 'medium' })),
    firstFix: 'Change the title.',
    working: ['Loads quickly.'],
    setup: { checks: [], viaTagManager: false, also: [], help: [] },
  }
  test('a stored report comes back', () => {
    assert.deepEqual(readStoredReport(report), report)
  })
  test('nothing stored, or something else stored, is null', () => {
    assert.equal(readStoredReport(null), null)
    assert.equal(readStoredReport({ ...report, findings: 'none' }), null)
  })
})

describe('leadStatus', () => {
  test('only a sent email reads as emailed', () => {
    assert.equal(leadStatus('sent').to, 'Emailed to')
    for (const status of ['failed', 'pending', 'sending', 'no_report', null, 'something else']) {
      assert.doesNotMatch(leadStatus(status).to, /^Emailed/)
      assert.notEqual(leadStatus(status).label, 'Emailed')
    }
  })
  test('only a failed email can be retried', () => {
    assert.equal(leadStatus('failed').label, 'Email failed')
    assert.equal(leadStatus('failed').canRetry, true)
    for (const status of ['sent', 'pending', 'sending', 'no_report', null]) assert.equal(leadStatus(status).canRetry, false)
  })
  test('pending and sending are both waiting for the report', () => {
    assert.deepEqual(leadStatus('pending'), leadStatus('sending'))
    assert.equal(leadStatus('pending').label, 'Waiting for the report')
  })
  test('no report, and rows from before status was kept', () => {
    assert.equal(leadStatus('no_report').label, 'Report could not be written')
    assert.equal(leadStatus(null).label, 'Asked for by email')
  })
})

describe('runStatus and enquiryStatus', () => {
  test('a failed run says so', () => {
    assert.equal(runStatus('failed').label, 'Report failed')
    assert.equal(runStatus('done').label, 'Not saved')
    assert.equal(runStatus(null).label, 'Not saved')
  })
  test('an enquiry shows whether the notice went out', () => {
    assert.equal(enquiryStatus('sent')?.tone, 'good')
    assert.equal(enquiryStatus('failed')?.tone, 'bad')
    assert.equal(enquiryStatus(null), null)
  })
})

describe('pages', () => {
  test('a whole number from 1 up is kept, anything else is page 1', () => {
    assert.equal(parsePageParam('3'), 3)
    for (const value of [undefined, '', '0', '-2', '1.5', '2abc', '03', '1e3', '99999999', ['2', '3']]) assert.equal(parsePageParam(value), 1)
  })
  test('parsePages reads each list on its own', () => {
    assert.deepEqual(parsePages({ leads: '2', reports: '3', questions: 'x', other: '9' }), { enquiries: 1, leads: 2, reports: 3, questions: 1 })
  })
  test('pageCount', () => {
    assert.equal(pageCount(0), 1)
    assert.equal(pageCount(PAGE_SIZE), 1)
    assert.equal(pageCount(PAGE_SIZE + 1), 2)
  })
  test('pageHref moves one list and keeps the others', () => {
    const pages = { enquiries: 1, leads: 2, reports: 3, questions: 1 }
    assert.equal(pageHref(pages, 'leads', 3), '/dashboard/leads?leads=3&reports=3#leads')
    assert.equal(pageHref(pages, 'leads', 1), '/dashboard/leads?reports=3#leads')
    assert.equal(pageHref({ ...pages, leads: 1, reports: 1 }, 'questions', 1), '/dashboard/leads#questions')
  })
})

describe('leadContact', () => {
  test('the columns win over the logged line', () => {
    assert.deepEqual(leadContact({ input: 'https://example.com/ from Sam <SAM@example.com>', email: 'sam@example.com', name: 'Sam Lee' }), { url: 'https://example.com/', name: 'Sam Lee', email: 'sam@example.com' })
  })
  test('an older row falls back to the logged line', () => {
    assert.deepEqual(leadContact({ input: 'https://example.com/ from Sam <sam@example.com>', email: null, name: null }), { url: 'https://example.com/', name: 'Sam', email: 'sam@example.com' })
  })
})

describe('emailsByRun', () => {
  const lead = (reportRef: string | null, email: string) => ({ reportRef, email, name: null, input: `https://example.com/ from <${email}>` })
  test('a run gets the email of the lead that points at it, and no other', () => {
    const byRun = emailsByRun([lead('run1', 'ann@example.com'), lead('run2', 'bo@example.com')])
    assert.equal(byRun.get('run1')?.email, 'ann@example.com')
    assert.equal(byRun.get('run2')?.email, 'bo@example.com')
    assert.equal(byRun.get('run3'), undefined)
  })
  test('an older lead with no reportRef links to nothing', () => {
    assert.equal(emailsByRun([lead(null, 'old@example.com')]).size, 0)
  })
  test('the newest lead for a run wins', () => {
    assert.equal(emailsByRun([lead('run1', 'new@example.com'), lead('run1', 'old@example.com')]).get('run1')?.email, 'new@example.com')
  })
})
