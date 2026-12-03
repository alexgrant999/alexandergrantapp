import { before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createSessionToken, verifySessionToken } from '@/lib/auth/session'
import {
  hashSignInToken,
  MEMBER_COOKIE_MAX_AGE_SECONDS,
  memberCookieName,
  memberCookieOptions,
  newSignInToken,
  SIGN_IN_LIMITS,
  signInRateLimited,
  signInTokenLive,
  signMemberCookie,
  verifyMemberCookie,
} from '@/lib/services/meetup-auth'

before(() => {
  process.env.SESSION_SECRET = 'test-secret-for-meetup-auth-only'
})

describe('sign in tokens', () => {
  test('a new token is 32 random bytes as base64url, and only its sha256 is kept', () => {
    const { token, tokenHash } = newSignInToken()
    assert.match(token, /^[A-Za-z0-9_-]{43}$/)
    assert.equal(Buffer.from(token, 'base64url').length, 32)
    assert.equal(tokenHash, crypto.createHash('sha256').update(token).digest('hex'))
    assert.equal(hashSignInToken(token), tokenHash)
    assert.notEqual(newSignInToken().token, token)
  })

  test('anything that is not a token shape is refused before hashing', () => {
    const { token } = newSignInToken()
    for (const junk of ['', 'short', `${token}A`, token.slice(1), `${token.slice(0, 42)}.`, `${token.slice(0, 42)}/`, `${token.slice(0, 42)}+`, ' '.repeat(43)]) {
      assert.equal(hashSignInToken(junk), null, JSON.stringify(junk))
    }
  })

  test('live only while unused and before expiry', () => {
    const now = new Date('2026-12-03T10:00:00Z')
    const later = new Date(now.getTime() + 60_000)
    const earlier = new Date(now.getTime() - 1)
    assert.equal(signInTokenLive({ usedAt: null, expiresAt: later }, now), true)
    assert.equal(signInTokenLive({ usedAt: earlier, expiresAt: later }, now), false)
    assert.equal(signInTokenLive({ usedAt: null, expiresAt: now }, now), false)
    assert.equal(signInTokenLive({ usedAt: null, expiresAt: earlier }, now), false)
  })
})

describe('sign in rate limits', () => {
  const clear = { member15Min: 0, memberDay: 0, ipHour: 0 }
  test('limits are the documented ones', () => {
    assert.deepEqual(SIGN_IN_LIMITS, { perMember15Min: 3, perMemberDay: 8, perIpHour: 10 })
  })
  test('3 per member per 15 minutes', () => {
    assert.equal(signInRateLimited({ ...clear, member15Min: 2 }), false)
    assert.equal(signInRateLimited({ ...clear, member15Min: 3 }), true)
  })
  test('8 per member per day', () => {
    assert.equal(signInRateLimited({ ...clear, memberDay: 7 }), false)
    assert.equal(signInRateLimited({ ...clear, memberDay: 8 }), true)
  })
  test('10 per address per hour, skipped when there is no address', () => {
    assert.equal(signInRateLimited({ ...clear, ipHour: 9 }), false)
    assert.equal(signInRateLimited({ ...clear, ipHour: 10 }), true)
    assert.equal(signInRateLimited({ ...clear, ipHour: null }), false)
  })
})

describe('member cookie', () => {
  const member = { id: 'cmember0001', groupId: 'g1', sessionVersion: 3 }
  const now = Date.UTC(2026, 11, 3, 10)

  test('name and options', () => {
    assert.equal(memberCookieName('claude-and-such'), 'mm_claude-and-such')
    const options = memberCookieOptions()
    assert.equal(options.httpOnly, true)
    assert.equal(options.sameSite, 'lax')
    assert.equal(options.path, '/meet')
    assert.equal(options.maxAge, 60 * 60 * 24 * 30)
  })

  test('round trip, for 30 days', () => {
    const value = signMemberCookie(member, now)
    assert.deepEqual(verifyMemberCookie(value, 'g1', now + 1000), { memberId: 'cmember0001', sessionVersion: 3 })
    assert.equal(verifyMemberCookie(value, 'g1', now + MEMBER_COOKIE_MAX_AGE_SECONDS * 1000 - 1)?.memberId, 'cmember0001')
    assert.equal(verifyMemberCookie(value, 'g1', now + MEMBER_COOKIE_MAX_AGE_SECONDS * 1000), null)
  })

  test('bound to its group', () => {
    assert.equal(verifyMemberCookie(signMemberCookie(member, now), 'g2', now), null)
  })

  test('any change to a part breaks it', () => {
    const [id, version, expires, signature] = signMemberCookie(member, now).split('.')
    const flip = (s: string) => (s[0] === 'A' ? `B${s.slice(1)}` : `A${s.slice(1)}`)
    assert.equal(verifyMemberCookie([flip(id), version, expires, signature].join('.'), 'g1', now), null)
    assert.equal(verifyMemberCookie([id, '4', expires, signature].join('.'), 'g1', now), null)
    assert.equal(verifyMemberCookie([id, version, String(Number(expires) + 1), signature].join('.'), 'g1', now), null)
    assert.equal(verifyMemberCookie([id, version, expires, flip(signature)].join('.'), 'g1', now), null)
    assert.equal(verifyMemberCookie([id, version, expires].join('.'), 'g1', now), null)
    assert.equal(verifyMemberCookie(undefined, 'g1', now), null)
    assert.equal(verifyMemberCookie('', 'g1', now), null)
  })

  test('a cookie signed with another secret is refused, and no secret refuses everything', () => {
    const value = signMemberCookie(member, now)
    process.env.SESSION_SECRET = 'a-different-secret'
    assert.equal(verifyMemberCookie(value, 'g1', now), null)
    delete process.env.SESSION_SECRET
    assert.equal(verifyMemberCookie(value, 'g1', now), null)
    assert.throws(() => signMemberCookie(member, now), /SESSION_SECRET/)
    process.env.SESSION_SECRET = 'test-secret-for-meetup-auth-only'
  })
})

describe('one secret, separate purposes', () => {
  test('a dashboard session value never verifies as a member cookie', async () => {
    const dashboard = await createSessionToken()
    assert.equal(await verifySessionToken(dashboard), true)
    for (const groupId of ['g1', '', dashboard.split('.')[0]]) {
      assert.equal(verifyMemberCookie(dashboard, groupId), null)
    }
  })

  test('a member cookie never verifies as a dashboard session', async () => {
    const value = signMemberCookie({ id: '1234567890', groupId: 'g1', sessionVersion: 1 })
    assert.equal(await verifySessionToken(value), false)
  })

  test("the member HMAC moved into the dashboard's format does not verify", async () => {
    const [, , expires, signature] = signMemberCookie({ id: 'cmember0001', groupId: 'g1', sessionVersion: 1 }).split('.')
    const asHex = Buffer.from(signature, 'base64url').toString('hex')
    assert.equal(asHex.length, 64)
    assert.equal(await verifySessionToken(`${expires}.${asHex}`), false)
  })

  test("the dashboard HMAC moved into the member format does not verify, even with digits for every part", async () => {
    const [expires, hex] = (await createSessionToken()).split('.')
    const asBase64url = Buffer.from(hex, 'hex').toString('base64url')
    assert.equal(asBase64url.length, 43)
    for (const id of ['cmember0001', expires]) {
      for (const groupId of ['g1', '']) {
        assert.equal(verifyMemberCookie(`${id}.1.${expires}.${asBase64url}`, groupId), null)
      }
    }
  })
})
