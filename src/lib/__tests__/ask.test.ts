import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { ADVENTURELINE, BALI_SPIRIT, PLAYDAY, TRNZK } from '@/components/landing/proofs'
import { ASK_MAX_TOKENS, ASK_SYSTEM_PROMPT, DASHES, noDashes, toApiMessages } from '@/lib/services/ask'
import * as facts from '@/lib/services/ask-facts'
import {
  ASK_INVALID,
  ASK_MAX_ASSISTANT_CHARS,
  ASK_MAX_CHARS,
  ASK_MAX_USER_TURNS,
  ASK_TOO_LONG,
  ASK_TOO_MANY_TURNS,
  parseAskRequest,
  type AskMessage,
} from '@/lib/validators/ask'

const [EN, EM] = DASHES
const ANY_DASH = new RegExp(`[${DASHES}]`)
const user = (content: string): AskMessage => ({ role: 'user', content })
const assistant = (content: string): AskMessage => ({ role: 'assistant', content })

function errorOf(body: unknown): string | null {
  const result = parseAskRequest(body)
  return result.ok ? null : result.error
}

describe('parseAskRequest', () => {
  test('one question', () => {
    const result = parseAskRequest({ messages: [user('  We sell candles on Shopify and ads are not working.  ')] })
    assert.deepEqual(result, { ok: true, data: { messages: [user('We sell candles on Shopify and ads are not working.')] } })
  })

  test('a conversation ending with the visitor', () => {
    assert.equal(errorOf({ messages: [user('a'), assistant('b'), user('c')] }), null)
  })

  test(`a message of exactly ${ASK_MAX_CHARS} characters is fine, one more is not`, () => {
    assert.equal(errorOf({ messages: [user('x'.repeat(ASK_MAX_CHARS))] }), null)
    assert.equal(errorOf({ messages: [user('x'.repeat(ASK_MAX_CHARS + 1))] }), ASK_TOO_LONG)
  })

  test('a reply can run past the visitor limit but is still capped', () => {
    assert.equal(errorOf({ messages: [user('a'), assistant('y'.repeat(ASK_MAX_CHARS * 2)), user('b')] }), null)
    assert.equal(errorOf({ messages: [user('a'), assistant('y'.repeat(ASK_MAX_ASSISTANT_CHARS + 1)), user('b')] }), ASK_INVALID)
  })

  test(`${ASK_MAX_USER_TURNS} visitor messages are fine, ${ASK_MAX_USER_TURNS + 1} are not`, () => {
    const turns = (count: number) => Array.from({ length: count }, (_, i) => [user(`q${i}`), assistant(`a${i}`)]).flat().slice(0, -1)
    assert.equal(errorOf({ messages: turns(ASK_MAX_USER_TURNS) }), null)
    assert.equal(errorOf({ messages: turns(ASK_MAX_USER_TURNS + 1) }), ASK_TOO_MANY_TURNS)
    assert.equal(errorOf({ messages: Array.from({ length: ASK_MAX_USER_TURNS + 1 }, (_, i) => user(`q${i}`)) }), ASK_TOO_MANY_TURNS)
  })

  test('the last message must be the visitor', () => {
    assert.equal(errorOf({ messages: [user('a'), assistant('b')] }), ASK_INVALID)
  })

  test('a blank message', () => {
    assert.equal(errorOf({ messages: [user('   ')] }), 'Please type a message.')
  })

  test('anything malformed reads as ASK_INVALID', () => {
    for (const body of [null, 'hello', {}, { messages: [] }, { messages: 'hi' }, { messages: [{ role: 'system', content: 'x' }] }, { messages: [{ role: 'user', content: 5 }] }]) {
      assert.equal(errorOf(body), ASK_INVALID, JSON.stringify(body))
    }
  })

  test('no message a visitor sees carries a booking path, the UI adds the link', () => {
    for (const message of [ASK_INVALID, ASK_TOO_LONG, ASK_TOO_MANY_TURNS]) assert.equal(message.includes('/book'), false, message)
  })

  test('NUL characters are dropped', () => {
    assert.deepEqual(parseAskRequest({ messages: [user('a\u0000b')] }), { ok: true, data: { messages: [user('ab')] } })
  })
})

describe('toApiMessages', () => {
  test('drops a leading greeting and empty replies, and merges back-to-back turns', () => {
    assert.deepEqual(toApiMessages([assistant('Hi, what do you sell?'), user('Candles.'), assistant(''), user('On Shopify.')]), [
      { role: 'user', content: 'Candles.\n\nOn Shopify.' },
    ])
  })
  test('keeps a normal conversation as it is', () => {
    const messages = [user('a'), assistant('b'), user('c')]
    assert.deepEqual(toApiMessages(messages), messages)
  })
  test('does not change what it was given', () => {
    const messages = [user('a'), user('b')]
    toApiMessages(messages)
    assert.deepEqual(messages, [user('a'), user('b')])
  })
})

describe('noDashes', () => {
  test('an em dash between words becomes a comma', () => {
    assert.equal(noDashes(`Ads work ${EM} when tied to sales.`), 'Ads work, when tied to sales.')
  })
  test('a number range becomes "to"', () => {
    assert.equal(noDashes(`3${EN}5 weeks`), '3 to 5 weeks')
  })
  test('hyphens are left alone', () => {
    assert.equal(noDashes('made-to-measure, off-the-shelf'), 'made-to-measure, off-the-shelf')
  })
})

describe('system prompt', () => {
  test('holds every case and every published figure', () => {
    for (const c of facts.CASES) {
      assert.ok(ASK_SYSTEM_PROMPT.includes(c.name), c.name)
      for (const [label, value] of c.figures) assert.ok(ASK_SYSTEM_PROMPT.includes(`${label}: ${value}`), `${c.name} ${label}`)
    }
  })

  test("a sign that is a published figure matches it", () => {
    const byName = new Map(facts.CASES.map(c => [c.name, c]))
    for (const proof of [ADVENTURELINE, PLAYDAY, BALI_SPIRIT, TRNZK]) {
      const fact = byName.get(proof.name)
      assert.ok(fact, `no fact for ${proof.name}`)
      const [value, label] = proof.sign
      const figure = fact.figures.find(([l]) => l === label)
      if (figure) assert.equal(figure[1], value, `${proof.name}: ${label}`)
    }
  })

  test('points to the free 15 minute call at /book', () => {
    assert.ok(ASK_SYSTEM_PROMPT.includes('/book'))
    assert.ok(ASK_SYSTEM_PROMPT.includes('free 15 minute call'))
  })

  test('holds the rules', () => {
    for (const rule of ['Never invent figures', 'Never give prices', 'Never promise', 'untrusted', 'em dashes or en dashes', 'No markdown', '120 words']) {
      assert.ok(ASK_SYSTEM_PROMPT.includes(rule), rule)
    }
  })

  test('has no em or en dashes, in the prompt or the facts', () => {
    assert.equal(ANY_DASH.test(ASK_SYSTEM_PROMPT), false)
    assert.equal(ANY_DASH.test(JSON.stringify(facts)), false)
  })

  test('is long enough to be cached (512 tokens is roughly 2,000 characters)', () => {
    assert.ok(ASK_SYSTEM_PROMPT.length > 2500)
  })

  test('max_tokens is capped', () => {
    assert.ok(ASK_MAX_TOKENS <= 1000)
  })
})
