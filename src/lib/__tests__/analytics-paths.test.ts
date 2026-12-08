import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { analyticsAllowed, analyticsAllowedAt } from '@/lib/analytics-paths'

const TOKEN = 'made-up-token-for-tests'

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

describe('no Google tag on the client portal, the dashboard or sign-in', () => {
  const blocked = [
    '/portal',
    '/portal/',
    `/portal/${TOKEN}`,
    `/portal/${TOKEN}/`,
    `/portal/${TOKEN}/invoices/inv_123`,
    '/dashboard',
    '/dashboard/',
    '/dashboard/leads',
    '/dashboard/leads/cm4abc123',
    '/dashboard/clients/cm4abc123/invoices',
    '/auth',
    '/auth/login',
    '/auth/callback',
    // Other spellings of the same paths.
    `/Portal/${TOKEN}`,
    `//portal//${TOKEN}`,
    `/%70ortal/${TOKEN}`,
    `portal/${TOKEN}`,
    '/DASHBOARD/leads',
    '/dashboard%2Fleads',
    '//auth/callback',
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
    '/site-report',
    '/privacy',
    '/articles',
    '/wix-booking-alternative',
    // Public pages that only start with the same letters.
    '/portals',
    '/portal-guide',
    '/dashboards',
    '/authors',
    '/articles/portal',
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
    [`/portal/${TOKEN}`, recap, false],
    [`https://alexandergrant.app/portal/${TOKEN}?tab=invoices`, recap, false],
    ['/dashboard/leads', 'https://alexandergrant.app/', false],
    ['/auth/login', 'https://alexandergrant.app/', false],
    ['?tab=invoices', `https://alexandergrant.app/portal/${TOKEN}`, false],
    ['#top', 'https://alexandergrant.app/dashboard/leads', false],
    [undefined, `https://alexandergrant.app/portal/${TOKEN}`, false],
    ['/', `https://alexandergrant.app/portal/${TOKEN}`, true],
    ['/site-report', 'https://alexandergrant.app/dashboard', true],
    [null, hub, false],
    [undefined, recap, true],
    ['http://[bad', recap, false],
  ]
  for (const [url, current, expected] of cases) {
    test(`${String(url)} from ${current}: ${expected}`, () => assert.equal(analyticsAllowedAt(url, current), expected))
  }
})
