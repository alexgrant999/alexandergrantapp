import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { handleBase, handleFromName, MeetupInputError, memberAdminState, parseLinks, pickNextSession, requireId } from '@/lib/services/meetup-hub'
import { buildAddedEmail, buildSignInEmail, headerText } from '@/lib/services/meetup-email'
import { approveMemberSchema, recapItemSchema, renameMemberSchema, requestSignInSchema } from '@/lib/validators/meetup-hub'

const HANDLE_RULE = /^[a-z0-9][a-z0-9-]{1,29}$/
const T = new Date('2026-12-03T00:00:00Z')

describe('handles', () => {
  test('made from the name, always within the handle rule', () => {
    assert.equal(handleBase('Siddh Pammi'), 'siddh-pammi')
    assert.equal(handleBase('  José  Núñez '), 'jose-nunez')
    for (const name of ['A', '!!!', '李', 'x'.repeat(80), 'Ann-', '-Bo-', 'a'.repeat(29) + ' b']) {
      assert.match(handleBase(name), HANDLE_RULE, name)
    }
  })
  test('the lowest free number when taken', () => {
    assert.equal(handleFromName('Sid', new Set(['sid'])), 'sid-2')
    assert.equal(handleFromName('Sid', new Set(['sid', 'sid-2'])), 'sid-3')
    const long = 'x'.repeat(40)
    const taken = new Set([handleBase(long)])
    assert.match(handleFromName(long, taken), HANDLE_RULE)
    assert.ok(!taken.has(handleFromName(long, taken)))
  })
})

test('requireId refuses a missing id before it can widen a query', () => {
  for (const bad of [undefined, null, '', '   ', 7, {}, 'x'.repeat(65)]) {
    assert.throws(() => requireId(bad), MeetupInputError)
  }
  assert.equal(requireId('cmember0001'), 'cmember0001')
})

describe('next session', () => {
  const now = new Date('2026-12-05T00:00:00Z')
  const at = (iso: string) => new Date(iso)
  const poll = (slug: string, created: string, chosen: [string, string] | null, closed = false) => ({
    slug,
    createdAt: at(created),
    closedAt: closed ? at(created) : null,
    chosen: chosen ? { startsAt: at(chosen[0]), endsAt: at(chosen[1]) } : null,
  })
  const first = poll('first', '2026-11-20T00:00:00Z', ['2026-12-03T22:00:00Z', '2026-12-03T23:00:00Z'])
  const second = poll('second', '2026-12-04T00:00:00Z', ['2026-12-10T22:00:00Z', '2026-12-10T23:00:00Z'])
  const third = poll('third', '2026-12-04T01:00:00Z', ['2026-12-17T22:00:00Z', '2026-12-17T23:00:00Z'])
  const undecidedOld = poll('undecided-old', '2026-12-01T00:00:00Z', null)
  const undecidedNew = poll('undecided-new', '2026-12-04T02:00:00Z', null)
  const undecidedClosed = poll('undecided-closed', '2026-12-04T03:00:00Z', null, true)

  test('the soonest decided session that has not ended', () => {
    assert.equal(pickNextSession([third, first, second, undecidedNew], now)?.slug, 'second')
  })
  test('a session under way still counts', () => {
    assert.equal(pickNextSession([first], at('2026-12-03T22:30:00Z'))?.slug, 'first')
  })
  test('else the newest undecided one that is still open', () => {
    assert.equal(pickNextSession([first, undecidedOld, undecidedNew, undecidedClosed], now)?.slug, 'undecided-new')
  })
  test('nothing when every session is over and none is open', () => {
    assert.equal(pickNextSession([first, undecidedClosed], now), null)
  })
})

test('the welcome email is ticked by default', () => {
  assert.equal(approveMemberSchema.parse({ groupId: 'g1', memberId: 'm', name: 'Sid' }).sendWelcome, true)
  assert.equal(approveMemberSchema.parse({ groupId: 'g1', memberId: 'm', name: 'Sid', sendWelcome: false }).sendWelcome, false)
})

test('member admin states', () => {
  assert.equal(memberAdminState({ approvedAt: null, removedAt: null, verifiedAt: null }), 'pending')
  assert.equal(memberAdminState({ approvedAt: T, removedAt: null, verifiedAt: null }), 'approved')
  assert.equal(memberAdminState({ approvedAt: T, removedAt: null, verifiedAt: T }), 'member')
  assert.equal(memberAdminState({ approvedAt: T, removedAt: T, verifiedAt: T }), 'removed')
  assert.equal(memberAdminState({ approvedAt: null, removedAt: T, verifiedAt: null }), 'removed')
})

test('stored links keep only well formed http and https, up to the cap', () => {
  const links = parseLinks(
    [
      { label: 'One', url: 'https://one.example' },
      { label: 'Script', url: 'javascript:alert(1)' },
      { label: 'Data', url: 'data:text/html,hi' },
      { label: 'Broken', url: 'https://' },
      { url: 'https://nolabel.example' },
      'junk',
      { label: 'Two', url: 'http://two.example' },
      { label: 'Three', url: 'https://three.example' },
    ],
    2,
  )
  assert.deepEqual(links, [{ label: 'One', url: 'https://one.example' }, { label: 'Two', url: 'http://two.example' }])
  assert.deepEqual(parseLinks({ not: 'a list' }, 5), [])
})

describe('emails', () => {
  test('the sign in email has no name until the member has signed in before', () => {
    const first = buildSignInEmail({ name: null, groupName: 'Claude and Such', url: 'https://alexandergrant.app/meet/hub/claude-and-such/sign-in/abc' })
    assert.match(first.text, /^Hi,/)
    assert.match(first.html, /Hi,/)
    const again = buildSignInEmail({ name: 'Sid Pammi', groupName: 'Claude and Such', url: 'https://x.example/a' })
    assert.match(again.text, /^Hi Sid,/)
  })
  test('text from people is escaped in html, and headers cannot be split', () => {
    const email = buildSignInEmail({ name: '<img src=x onerror=alert(1)>', groupName: 'Group "A" <b>', url: 'https://x.example/?a="b"' })
    assert.ok(!email.html.includes('<img'))
    assert.ok(!email.html.includes('<b>'))
    assert.ok(email.html.includes('href="https://x.example/?a=&quot;b&quot;"'))
    assert.equal(headerText('Line one\r\nBcc: someone'), 'Line one Bcc: someone')
    assert.ok(!headerText('Name "quoted" <addr>').match(/["<>]/))
  })
  test('the added email carries no name and no token, only the sign in page', () => {
    const email = buildAddedEmail({ groupName: 'Claude and Such', url: 'https://alexandergrant.app/meet/hub/claude-and-such/sign-in' })
    assert.ok(email.text.includes('https://alexandergrant.app/meet/hub/claude-and-such/sign-in'))
    assert.ok(!/\/sign-in\/[A-Za-z0-9_-]{20,}/.test(email.text))
    assert.match(email.subject, /You're in: Claude and Such/)
  })
})

describe('validators', () => {
  test('sign in lower cases the address', () => {
    const parsed = requestSignInSchema.parse({ group: 'claude-and-such', email: ' Sid@Example.COM ', startedAt: '1' })
    assert.equal(parsed.email, 'sid@example.com')
  })
  test('approve needs exactly one of a member or a poll answer', () => {
    const base = { groupId: 'g1', name: 'Sid', sendWelcome: true }
    assert.equal(approveMemberSchema.safeParse(base).success, false)
    assert.equal(approveMemberSchema.safeParse({ ...base, memberId: 'm', responseId: 'r' }).success, false)
    assert.equal(approveMemberSchema.safeParse({ ...base, memberId: 'm' }).success, true)
    assert.equal(approveMemberSchema.safeParse({ ...base, responseId: 'r' }).success, true)
  })
  test('handles follow the rule', () => {
    assert.equal(renameMemberSchema.safeParse({ memberId: 'm', name: 'Sid', handle: 'Sid' }).data?.handle, 'sid')
    assert.equal(renameMemberSchema.safeParse({ memberId: 'm', name: 'Sid', handle: '-sid' }).success, false)
    assert.equal(renameMemberSchema.safeParse({ memberId: 'm', name: 'Sid', handle: 'a' }).success, false)
  })
  test('recap items refuse links that are not http or https, and read blanks as null', () => {
    const base = { recapId: 'r1', kind: 'demo', memberId: '', title: 'A demo', links: [], minutes: '' }
    const parsed = recapItemSchema.parse(base)
    assert.equal(parsed.memberId, null)
    assert.equal(parsed.minutes, null)
    assert.equal(parsed.heldBack, false)
    assert.equal(parsed.checked, false)
    assert.equal(recapItemSchema.safeParse({ ...base, links: [{ label: 'x', url: 'javascript:alert(1)' }] }).success, false)
    assert.equal(recapItemSchema.safeParse({ ...base, kind: 'secret' }).success, false)
  })
})
