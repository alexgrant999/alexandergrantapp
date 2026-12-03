import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { analyticsAllowed, analyticsAllowedAt } from '@/lib/analytics-paths'

const TOKEN = 'k3v9Qw8x2Lp0aZrT5yUiOp1sDfGhJkLmNbVcXzAs4Df'

describe('no Google tag on token paths or the members area', () => {
  const blocked = [
    '/book/manage',
    `/book/manage/${TOKEN}`,
    '/meet/hub',
    '/meet/hub/',
    '/meet/hub/claude-and-such',
    '/meet/hub/claude-and-such/sign-in',
    `/meet/hub/claude-and-such/sign-in/${TOKEN}`,
    `/meet/hub/claude-and-such/digest/${TOKEN}`,
    '/meet/hub/claude-and-such/members',
    '/meet/hub/claude-and-such/settings',
    '/meet/claude-and-such-3f2a1b/follow-up',
    `/meet/claude-and-such-3f2a1b/follow-up/${TOKEN}`,
    `/meet/claude-and-such-3f2a1b/follow-up/${TOKEN}/`,
    // Other spellings of the same paths.
    `/Meet/Hub/claude-and-such/sign-in/${TOKEN}`,
    `//meet//hub/claude-and-such/sign-in/${TOKEN}`,
    `/meet/%68ub/claude-and-such/sign-in/${TOKEN}`,
    `/meet/x/FOLLOW-UP/${TOKEN}`,
    '/meet/hub/%E0%A4%A',
  ]
  for (const path of blocked) {
    test(`blocked: ${path}`, () => assert.equal(analyticsAllowed(path), false))
  }
})

describe('tagged pages stay tagged', () => {
  const allowed = [
    '/',
    '/book',
    '/book/thanks',
    '/meet/claude-and-such-3f2a1b',
    '/meet/claude-and-such-3f2a1b/session',
    '/meet/claude-and-such-3f2a1b/recap',
    '/meet/hubbub-3f2a1b',
    '/meet/hubbub-3f2a1b/session',
    '/meet/claude-and-such-3f2a1b/follow-ups-are-not-a-route',
  ]
  for (const path of allowed) {
    test(`allowed: ${path}`, () => assert.equal(analyticsAllowed(path), true))
  }
})

describe('client side navigation: the URL given to pushState and replaceState', () => {
  const recap = 'https://alexandergrant.app/meet/claude-and-such-3f2a1b/recap'
  const hub = 'https://alexandergrant.app/meet/hub/claude-and-such'
  const cases: [string | null | undefined, string, boolean][] = [
    ['/meet/hub/claude-and-such', recap, false],
    ['/meet/hub/claude-and-such/members?kind=ask', recap, false],
    ['https://alexandergrant.app/meet/hub/claude-and-such', recap, false],
    ['hub/claude-and-such', 'https://alexandergrant.app/meet/', false],
    [`/meet/x/follow-up/${TOKEN}`, recap, false],
    ['/meet/claude-and-such-3f2a1b/session', hub, true],
    ['/', hub, true],
    ['?kind=ask', hub, false],
    ['?view=1', recap, true],
    ['#demos', recap, true],
    [null, hub, false],
    [undefined, recap, true],
    ['http://[bad', recap, false],
  ]
  for (const [url, current, expected] of cases) {
    test(`${String(url)} from ${current}: ${expected}`, () => assert.equal(analyticsAllowedAt(url, current), expected))
  }
})
