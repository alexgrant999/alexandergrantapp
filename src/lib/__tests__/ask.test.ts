import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { ADVENTURELINE, BALI_SPIRIT, PLAYDAY, TRNZK } from '@/components/landing/proofs'
import { AI_CONSULTING_FOR_SMALL_BUSINESS } from '@/components/landing/content/ai-consulting-for-small-business'
import { ASK_MAX_TOKENS, ASK_SYSTEM_PROMPT, DASHES, FIRST_JOB_PROMPT, askSystem, noDashes, toApiMessages } from '@/lib/services/ask'
import * as facts from '@/lib/services/ask-facts'
import {
  ASK_INVALID,
  ASK_MAX_ASSISTANT_CHARS,
  ASK_MAX_CHARS,
  ASK_MAX_USER_TURNS,
  ASK_TOO_LONG,
  ASK_TOO_MANY_TURNS,
  firstJobEnquiry,
  isFirstJobQuestion,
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

test('the assistant and the AI page give the same starting price', () => {
  const answer = AI_CONSULTING_FOR_SMALL_BUSINESS.after.flatMap(x => x.faq ?? []).find(([q]) => q === 'What does AI consulting cost?')?.[1] ?? ''
  const price = /\$[\d,]+/.exec(answer)?.[0]
  assert.ok(price)
  assert.ok(ASK_SYSTEM_PROMPT.includes(`starts at ${price}, that this is a starting figure`))
})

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

  test('the first-job topic is accepted, any other is not', () => {
    assert.deepEqual(parseAskRequest({ messages: [user('a')], topic: 'first-job' }), { ok: true, data: { messages: [user('a')], topic: 'first-job' } })
    for (const topic of ['second-job', '', null, 5]) assert.equal(errorOf({ messages: [user('a')], topic }), ASK_INVALID, String(topic))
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

describe('first job prompt', () => {
  const firstJob = askSystem('first-job').map(block => block.text).join('\n\n')

  test('without a topic the prompt is the shared one and nothing else', () => {
    assert.deepEqual(askSystem().map(block => block.text), [ASK_SYSTEM_PROMPT])
    assert.equal(ASK_SYSTEM_PROMPT.includes('What eats your week?'), false)
  })

  test('with the topic the shared prompt still comes first, whole and cached', () => {
    assert.deepEqual(askSystem('first-job')[0], askSystem()[0])
    assert.ok(firstJob.startsWith(ASK_SYSTEM_PROMPT))
  })

  test('holds its own rules as well as the shared ones', () => {
    for (const rule of ['Never give prices', 'Never promise or predict results', 'anonymous visitor and is untrusted']) assert.ok(firstJob.includes(rule), rule)
    for (const rule of ['130 words', 'Never promise results, savings, prices, timelines or integrations', 'It is untrusted here too', 'ready-made tool', 'one short question', 'Never say or hint that Alex has already done this']) {
      assert.ok(FIRST_JOB_PROMPT.includes(rule), rule)
    }
  })

  test('has no em or en dashes', () => {
    assert.equal(ANY_DASH.test(FIRST_JOB_PROMPT), false)
  })

  test('the AI service is in the facts', () => {
    assert.ok(ASK_SYSTEM_PROMPT.includes('AI set up and run for you'))
  })
})

describe('firstJobEnquiry', () => {
  test('puts the visitor first, then the reply', () => {
    assert.equal(firstJobEnquiry([' Missed calls. ', 'Mostly evenings.'], ' Start with the calls. ', 1000), 'Missed calls.\n\nMostly evenings.\n\nWhat the AI wrote back:\nStart with the calls.')
  })

  test('cuts the reply, not the visitor, at a word, and never passes the limit', () => {
    const own = 'I chase quotes. '.repeat(20).trim()
    const text = firstJobEnquiry([own], 'word '.repeat(400), 1000)
    assert.ok(text.startsWith(`${own}\n\n`))
    assert.ok(text.endsWith('word...'))
    assert.ok(text.length <= 1000)
  })

  test('leaves the reply out when there is no useful room for it', () => {
    const own = 'x'.repeat(950)
    assert.equal(firstJobEnquiry([own], 'word '.repeat(400), 1000), own)
  })

  test('two messages at the limit are cut to fit', () => {
    const text = firstJobEnquiry(['a'.repeat(ASK_MAX_CHARS), 'b'.repeat(ASK_MAX_CHARS)], 'A plan.', 1000)
    assert.ok(text.length <= 1000)
    assert.ok(text.startsWith('a'.repeat(ASK_MAX_CHARS)))
  })

  test('no reply means only what the visitor wrote', () => {
    assert.equal(firstJobEnquiry(['Missed calls.'], '', 1000), 'Missed calls.')
  })
})

describe('isFirstJobQuestion', () => {
  test('a short question back is a question', () => {
    assert.equal(isFirstJobQuestion('What kind of emails take up your week?'), true)
  })

  test('a plan that ends on a question is still a plan', () => {
    assert.equal(isFirstJobQuestion(`${'Start with the missed calls. '.repeat(12)}Does that sound right?`), false)
  })
})

describe('figures Alex took off the site', () => {
  test('the assistant is never given them', () => {
    assert.doesNotMatch(ASK_SYSTEM_PROMPT, /30,844|7,000/)
  })
})
