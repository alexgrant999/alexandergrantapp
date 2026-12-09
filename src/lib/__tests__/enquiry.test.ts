import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { buildEnquiryNotice } from '@/lib/services/enquiry'
import { ENQUIRY_EMPTY, ENQUIRY_INVALID, ENQUIRY_MAX_CHARS, ENQUIRY_SOURCE_UNKNOWN, ENQUIRY_TOO_LONG, parseEnquiry } from '@/lib/validators/enquiry'

describe('parseEnquiry', () => {
  test('trims and lowercases the email, tidies the rest', () => {
    assert.deepEqual(parseEnquiry({ email: ' Owner@Shop.com ', question: '  Can you fix my Wix site?\nIt is slow.  ', name: '  Sam   Lee ', source: 'home', company: '' }), {
      ok: true,
      data: { email: 'owner@shop.com', question: 'Can you fix my Wix site?\nIt is slow.', name: 'Sam Lee', source: 'home' },
    })
  })
  test('name is optional, and a blank one is dropped', () => {
    const result = parseEnquiry({ email: 'a@b.co', question: 'Hello', name: '   ' })
    assert.ok(result.ok && result.data.name === undefined)
    assert.ok(parseEnquiry({ email: 'a@b.co', question: 'Hello' }).ok)
  })
  test('a bad or missing email is refused, and so is one carrying a header', () => {
    for (const email of ['nope', '', undefined, 42, 'a@b.co\nBcc: x@y.z', `${'a'.repeat(250)}@b.co`]) {
      assert.deepEqual(parseEnquiry({ email, question: 'Hello' }), { ok: false, error: ENQUIRY_INVALID })
    }
  })
  test('a question is needed', () => {
    for (const question of ['', '   ', '\u0000', undefined, 7]) {
      assert.deepEqual(parseEnquiry({ email: 'a@b.co', question }), { ok: false, error: ENQUIRY_EMPTY })
    }
  })
  test('the question is measured after cleaning', () => {
    const full = 'x'.repeat(ENQUIRY_MAX_CHARS)
    const atLimit = parseEnquiry({ email: 'a@b.co', question: `  ${full}\u0000  ` })
    assert.ok(atLimit.ok && atLimit.data.question === full)
    assert.deepEqual(parseEnquiry({ email: 'a@b.co', question: `${full}x` }), { ok: false, error: ENQUIRY_TOO_LONG })
  })
  test('a lone surrogate does not reach the database', () => {
    const result = parseEnquiry({ email: 'a@b.co', question: 'Hi \ud800 there' })
    assert.ok(result.ok && result.data.question.isWellFormed())
  })
  test('a long name is refused', () => {
    assert.deepEqual(parseEnquiry({ email: 'a@b.co', question: 'Hello', name: 'x'.repeat(81) }), { ok: false, error: 'Please shorten your name.' })
  })
  test('a source that is not a short slug is dropped, not refused', () => {
    for (const source of [undefined, '', 'Home', 'home hero', '<script>', 'a'.repeat(41), '-home', 'home-', 12]) {
      const result = parseEnquiry({ email: 'a@b.co', question: 'Hello', source })
      assert.ok(result.ok && result.data.source === ENQUIRY_SOURCE_UNKNOWN, String(source))
    }
    for (const source of ['home', 'book-no-times', 'landing-wix-booking-alternative', 'a'.repeat(40)]) {
      const result = parseEnquiry({ email: 'a@b.co', question: 'Hello', source })
      assert.ok(result.ok && result.data.source === source, source)
    }
  })
  test('not an object', () => {
    for (const body of [null, 'x', [], 3]) assert.deepEqual(parseEnquiry(body), { ok: false, error: ENQUIRY_INVALID })
  })
})

describe('buildEnquiryNotice', () => {
  const enquiry = { email: 'owner@shop.com', name: 'Sam <b>Lee</b>', question: 'Do you work with "Wix" & Shopify?\n<script>alert(1)</script>', source: 'home' }
  const notice = buildEnquiryNotice(enquiry, 'alex@example.com')

  test('goes to Alex only, and a reply goes to the visitor', () => {
    assert.equal(notice.to, 'alex@example.com')
    assert.equal(notice.replyTo, 'owner@shop.com')
    assert.equal(notice.subject, 'Question from Sam <b>Lee</b>')
  })
  test('the text carries the question as written, the address and the source', () => {
    assert.ok(notice.text.includes(enquiry.question))
    assert.ok(notice.text.includes('Email: owner@shop.com'))
    assert.ok(notice.text.includes('Asked from: home'))
  })
  test('every visitor string is escaped in the HTML', () => {
    assert.ok(!notice.html.includes('<script>'))
    assert.ok(!notice.html.includes('<b>'))
    assert.ok(notice.html.includes('Sam &lt;b&gt;Lee&lt;/b&gt;'))
    assert.ok(notice.html.includes('Do you work with &quot;Wix&quot; &amp; Shopify?\n&lt;script&gt;alert(1)&lt;/script&gt;'))
    assert.ok(notice.html.includes('Asked from: home'))
  })
  test('without a name it leads with the address', () => {
    const plain = buildEnquiryNotice({ email: 'owner@shop.com', question: 'Hello', source: 'unknown' }, 'alex@example.com')
    assert.equal(plain.subject, 'Question from owner@shop.com')
    assert.ok(plain.text.startsWith('owner@shop.com asked'))
    assert.ok(plain.text.includes('Name: (not given)'))
  })
})
