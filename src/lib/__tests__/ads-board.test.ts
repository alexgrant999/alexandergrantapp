import { afterEach, beforeEach, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { searchGoogleAds, type GoogleAdsRow } from '@/lib/services/google-ads'
import { adsQueries, adsTarget, findAdsAccount, type AdsReader } from '@/lib/services/ads-report'
import {
  adsDailyQuery,
  adsPurchasesQuery,
  adsVerdict,
  buildSeries,
  callEvents,
  getAdsBoard,
  getAdsSeries,
  notRunningReason,
  purchaseEvents,
  readBoard,
  readSeries,
  sumOutcome,
  type AdsBooking,
  type AdsBookingsReader,
  type AdsVerdictEvidence,
} from '@/lib/services/ads-board'
import type { AdsOutcome, AdsRange, AdsVerdictRules } from '@/types/ads'

const alexgrant = findAdsAccount('alexgrant')!
const playday = findAdsAccount('playday')!
const CALL_RULES = alexgrant.verdictRules
const PURCHASE_RULES = playday.verdictRules

describe('the verdict rules on the account records', () => {
  test('are the defaults the lead set', () => {
    assert.deepEqual(CALL_RULES, { minDaysShown: 7, minOutcomes: 3, spendWithNothing: 500, clicksWithNothing: null, maxCostPerCall: 350, minValuePerDollar: null } satisfies AdsVerdictRules)
    assert.deepEqual(PURCHASE_RULES, { minDaysShown: 7, minOutcomes: 3, spendWithNothing: 100, clicksWithNothing: 50, maxCostPerCall: null, minValuePerDollar: 2 } satisfies AdsVerdictRules)
    assert.deepEqual([alexgrant.outcomeKind, playday.outcomeKind, playday.purchaseActionId], ['calls', 'purchases', '7725772202'])
  })
})

describe('verdicts', () => {
  const calls = (count: number | null): AdsOutcome => ({ kind: 'calls', count, value: null })
  const purchases = (count: number | null, value: number | null = 0): AdsOutcome => ({ kind: 'purchases', count, value: count === null ? null : value })
  const seen = (over: Partial<AdsVerdictEvidence>): AdsVerdictEvidence => ({ notRunning: null, daysShown: 30, cost: 0, clicks: 0, outcome: calls(0), ...over })
  const forCalls = (over: Partial<AdsVerdictEvidence>) => adsVerdict(seen(over), CALL_RULES, 'USD')
  const forPurchases = (over: Partial<AdsVerdictEvidence>) => adsVerdict(seen({ outcome: purchases(0), ...over }), PURCHASE_RULES, 'USD')

  test('not running comes first, with Google\'s reason, whatever the figures say', () => {
    assert.deepEqual(forCalls({ notRunning: 'Paused', cost: 900, outcome: calls(9) }), { verdict: 'not-running', reason: 'Paused' })
    assert.deepEqual(forPurchases({ notRunning: 'Ended', cost: 900, clicks: 400 }), { verdict: 'not-running', reason: 'Ended' })
    assert.deepEqual(forCalls({ notRunning: 'Not serving: ads disapproved', daysShown: 0 }), { verdict: 'not-running', reason: 'Not serving: ads disapproved' })
  })

  test('too early below seven days shown, and seven is enough to be judged', () => {
    assert.deepEqual(forCalls({ daysShown: 6, cost: 900 }), { verdict: 'too-early', reason: 'Shown on 6 days so far' })
    assert.deepEqual(forCalls({ daysShown: 1, cost: 900 }), { verdict: 'too-early', reason: 'Shown on 1 day so far' })
    assert.deepEqual(forCalls({ daysShown: 0 }), { verdict: 'too-early', reason: 'Not shown in the last 30 days' })
    assert.equal(forCalls({ daysShown: 7, cost: 900 }).verdict, 'not-working')
    assert.deepEqual(forPurchases({ daysShown: 6, cost: 900, clicks: 400 }), { verdict: 'too-early', reason: 'Shown on 6 days so far' })
    assert.equal(forPurchases({ daysShown: 7, cost: 900, clicks: 400 }).verdict, 'not-working')
    assert.equal(forCalls({ daysShown: 6, cost: 300, outcome: calls(5) }).verdict, 'too-early', 'even with results that would read as working')
  })

  test('too early when the outcome could not be read', () => {
    assert.deepEqual(forCalls({ cost: 900, outcome: calls(null) }), { verdict: 'too-early', reason: 'Booked calls could not be read' })
    assert.deepEqual(forPurchases({ cost: 900, clicks: 400, outcome: purchases(null) }), { verdict: 'too-early', reason: 'Purchases could not be read' })
  })

  test('calls: working from three calls at 350 or less each', () => {
    assert.deepEqual(forCalls({ cost: 1050, outcome: calls(3) }), { verdict: 'working', reason: '3 calls at $350.00 each' })
    assert.deepEqual(forCalls({ cost: 361.5, outcome: calls(3) }), { verdict: 'working', reason: '3 calls at $120.50 each' })
    assert.deepEqual(forCalls({ cost: 100, outcome: calls(2) }), { verdict: 'too-early', reason: '2 calls at $50.00 each so far' })
    assert.deepEqual(forCalls({ cost: 40, outcome: calls(1) }), { verdict: 'too-early', reason: '1 call at $40.00 each so far' })
  })

  test('calls: not working from 500 spent with none, or three costing more than 350 each', () => {
    assert.deepEqual(forCalls({ cost: 500, outcome: calls(0) }), { verdict: 'not-working', reason: '0 calls from $500.00' })
    assert.deepEqual(forCalls({ cost: 512.4, outcome: calls(0) }), { verdict: 'not-working', reason: '0 calls from $512.40' })
    assert.deepEqual(forCalls({ cost: 499.99, outcome: calls(0) }), { verdict: 'too-early', reason: '0 calls from $499.99 so far' })
    assert.deepEqual(forCalls({ cost: 1050.01, outcome: calls(3) }), { verdict: 'not-working', reason: '3 calls at $350.00 each' })
    assert.deepEqual(forCalls({ cost: 1600, outcome: calls(4) }), { verdict: 'not-working', reason: '4 calls at $400.00 each' })
    assert.deepEqual(forCalls({ cost: 900, outcome: calls(2) }), { verdict: 'too-early', reason: '2 calls at $450.00 each so far' }, 'two dear calls are not yet three')
  })

  test('purchases: working from three worth at least twice the spend', () => {
    assert.deepEqual(forPurchases({ cost: 100, clicks: 80, outcome: purchases(3, 200) }), { verdict: 'working', reason: '3 purchases worth 2.0 times the spend' })
    assert.deepEqual(forPurchases({ cost: 100, clicks: 80, outcome: purchases(4, 310) }), { verdict: 'working', reason: '4 purchases worth 3.1 times the spend' })
    assert.deepEqual(forPurchases({ cost: 100, clicks: 80, outcome: purchases(2.99, 900) }), { verdict: 'too-early', reason: '2.99 purchases worth 9.0 times the spend so far' })
    assert.deepEqual(forPurchases({ cost: 0, clicks: 0, outcome: purchases(3, 90) }), { verdict: 'working', reason: '3 purchases worth $90.00 from no spend' })
  })

  test('purchases: not working from 100 spent over 50 clicks with none, or three worth less than twice the spend', () => {
    assert.deepEqual(forPurchases({ cost: 100, clicks: 50 }), { verdict: 'not-working', reason: '0 purchases from $100.00 and 50 clicks' })
    assert.deepEqual(forPurchases({ cost: 100, clicks: 49 }), { verdict: 'too-early', reason: '0 purchases from $100.00 so far' })
    assert.deepEqual(forPurchases({ cost: 99.99, clicks: 500 }), { verdict: 'too-early', reason: '0 purchases from $99.99 so far' })
    assert.deepEqual(forPurchases({ cost: 100, clicks: 80, outcome: purchases(3, 199.99) }), { verdict: 'not-working', reason: '3 purchases worth 1.9 times the spend' })
    assert.deepEqual(forPurchases({ cost: 100, clicks: 80, outcome: purchases(1, 20) }), { verdict: 'too-early', reason: '1 purchase worth 0.2 times the spend so far' })
  })

  test('a campaign is not running when paused, removed, ended, not started or unable to serve; limited by budget still runs', () => {
    const reason = (status: string, primaryStatus: string, primaryStatusReasons: string[] = []) => notRunningReason({ status, primaryStatus, primaryStatusReasons })
    assert.equal(reason('PAUSED', 'PAUSED'), 'Paused')
    assert.equal(reason('PAUSED', 'ELIGIBLE'), 'Paused')
    assert.equal(reason('REMOVED', 'REMOVED'), 'Removed')
    assert.equal(reason('ENABLED', 'ENDED'), 'Ended')
    assert.equal(reason('ENABLED', 'PENDING'), 'Scheduled to start')
    assert.equal(reason('ENABLED', 'NOT_ELIGIBLE', ['HAS_ADS_DISAPPROVED']), 'Not serving: ads disapproved')
    assert.equal(reason('ENABLED', 'MISCONFIGURED', ['NO_AD_GROUPS']), 'Not serving: no ad groups')
    assert.equal(reason('ENABLED', 'ELIGIBLE'), null)
    assert.equal(reason('ENABLED', 'LEARNING'), null)
    assert.equal(reason('ENABLED', 'LIMITED', ['BUDGET_CONSTRAINED']), null)
  })
})

// Noon in New York on 15 December 2026. Both accounts report on New York days.
const NOW = new Date('2026-12-15T17:00:00Z')
const TODAY = '2026-12-15'
const AT = '2026-12-15T16:55:00.000Z'
const SEARCH = '24594727086'
const SHOPIFY = '24594726864'
const T2 = '204299130844'
const T5 = '207873344372'

const budget = (customerId: string, id: string, units: number, extra: GoogleAdsRow['campaignBudget'] = {}) => ({ resourceName: `customers/${customerId}/campaignBudgets/${id}`, amountMicros: String(units * 1_000_000), period: 'DAILY', explicitlyShared: false, referenceCount: '1', ...extra })
const days = (first: string, count: number) => Array.from({ length: count }, (_, i) => new Date(Date.parse(`${first}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10))
const dayRow = (campaignId: string, date: string, impressions: number, clicks: number, cost: number): GoogleAdsRow => ({ campaign: { id: campaignId }, segments: { date }, metrics: { impressions: String(impressions), clicks: String(clicks), costMicros: String(cost * 1_000_000) } })

const ALEX_CAMPAIGNS: GoogleAdsRow[] = [
  { campaign: { id: SEARCH, name: 'AG Software, US', status: 'ENABLED', advertisingChannelType: 'SEARCH', primaryStatus: 'LEARNING', biddingStrategyType: 'TARGET_SPEND' }, campaignBudget: budget('5605819790', '1', 25), metrics: { impressions: '700', clicks: '35', costMicros: '420000000' } },
  { campaign: { id: SHOPIFY, name: 'AG Shopify growth, US and AU', status: 'PAUSED', advertisingChannelType: 'SEARCH', primaryStatus: 'PAUSED' }, campaignBudget: budget('5605819790', '2', 25, { explicitlyShared: true, referenceCount: '2' }), metrics: { impressions: '0', clicks: '0', costMicros: '0' } },
  { campaign: { id: '999', name: 'Old test', status: 'REMOVED', primaryStatus: 'REMOVED' }, campaignBudget: budget('5605819790', '3', 5, { referenceCount: '0' }), metrics: { impressions: '40', clicks: '2', costMicros: '10000000' } },
]
const ALEX_GROUPS: GoogleAdsRow[] = [
  { adGroup: { id: T2, name: 'T2 studio booking software', status: 'ENABLED', type: 'SEARCH_STANDARD', urlCustomParameters: [{ key: 'adgroup', value: 't2-studio-booking' }] }, campaign: { id: SEARCH, name: 'AG Software, US', status: 'ENABLED' }, metrics: { impressions: '300', clicks: '10', costMicros: '120000000' } },
  { adGroup: { id: T5, name: 'T5 AI consulting', status: 'PAUSED', type: 'SEARCH_STANDARD', urlCustomParameters: [{ key: 'adgroup', value: 't5-ai-consulting' }] }, campaign: { id: SEARCH, name: 'AG Software, US', status: 'ENABLED' }, metrics: { impressions: '400', clicks: '25', costMicros: '300000000' } },
  { adGroup: { id: '300', name: 'Shopify help', status: 'ENABLED', type: 'SEARCH_STANDARD' }, campaign: { id: SHOPIFY, name: 'AG Shopify growth, US and AU', status: 'PAUSED' }, metrics: { impressions: '0', clicks: '0', costMicros: '0' } },
]
// Shown on the ten days to yesterday at 60 a day, and a part of today. The removed campaign spent 10 on one day.
const ALEX_DAILY: GoogleAdsRow[] = [...days('2026-12-05', 10).map(date => dayRow(SEARCH, date, 100, 5, 60)), dayRow(SEARCH, TODAY, 29, 2, 17.28), dayRow('999', '2026-12-09', 40, 2, 10)]

const PLAYDAY_CAMPAIGNS: GoogleAdsRow[] = [
  { campaign: { id: '101', name: 'Tribeca Search', status: 'ENABLED', advertisingChannelType: 'SEARCH', primaryStatus: 'LIMITED', primaryStatusReasons: ['BUDGET_CONSTRAINED'] }, campaignBudget: budget('8018971884', '11', 30), metrics: { impressions: '2100', clicks: '35', costMicros: '70000000', conversions: 9, conversionsValue: 1200 } },
  { campaign: { id: '102', name: 'Sales Performance Max', status: 'PAUSED', advertisingChannelType: 'PERFORMANCE_MAX', primaryStatus: 'PAUSED' }, campaignBudget: budget('8018971884', '12', 22), metrics: { impressions: '0', clicks: '0', costMicros: '0' } },
]
const PLAYDAY_GROUPS: GoogleAdsRow[] = [{ adGroup: { id: '401', name: 'Ad group 1', status: 'ENABLED', type: 'SEARCH_STANDARD' }, campaign: { id: '101', name: 'Tribeca Search', status: 'ENABLED' }, metrics: { impressions: '2100', clicks: '35', costMicros: '70000000' } }]
const PLAYDAY_DAILY: GoogleAdsRow[] = days('2026-11-15', 30).map(date => dayRow('101', date, 300, 5, 10))
const purchase = (date: string | undefined, conversions: number, conversionsValue: number): GoogleAdsRow => ({ campaign: { id: '101' }, segments: { date, conversionAction: 'customers/8018971884/conversionActions/7725772202' }, metrics: { conversions, conversionsValue } })
const PLAYDAY_PURCHASES: GoogleAdsRow[] = [purchase('2026-11-20', 2, 400), purchase('2026-12-09', 1, 250), purchase('2026-12-10', 0.5, 20), purchase('2026-10-01', 4, 800)]

interface Tables {
  campaigns: GoogleAdsRow[]
  adGroups: GoogleAdsRow[]
  daily: GoogleAdsRow[]
  purchases?: GoogleAdsRow[]
  purchasesAllTime?: GoogleAdsRow[]
}

/** A stand-in for Google's search for the two accounts. `failing` is a customer id, or a piece of a query, that Google refuses. */
function fakeAds(accounts: Record<string, Tables>, failing: string[] = []) {
  const queries: { customerId: string; query: string }[] = []
  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    const url = String(input)
    if (url === 'https://oauth2.googleapis.com/token') return json({ access_token: 'test-access-token', expires_in: 3600 })
    assert.ok(url.endsWith('/googleAds:searchStream'), url)
    const customerId = url.match(/\/customers\/(\d+)\//)?.[1] ?? ''
    const query = (JSON.parse(String(init?.body)) as { query: string }).query
    queries.push({ customerId, query })
    if (failing.some(piece => piece === customerId || query.includes(piece))) return json({ error: { status: 'PERMISSION_DENIED', message: 'secret detail' } }, 403)
    const tables = accounts[customerId]
    const rows = query.includes('segments.conversion_action')
      ? query.includes('segments.date, ')
        ? tables.purchases
        : tables.purchasesAllTime
      : query.includes(' FROM ad_group ')
        ? tables.adGroups
        : query.includes('segments.date, ')
          ? tables.daily
          : tables.campaigns
    return json([{ results: rows ?? [] }])
  }
  return { handler, queries, of: (customerId: string) => queries.filter(q => q.customerId === customerId).map(q => q.query) }
}

const viaFetch: AdsReader = async (account, query) => ({ rows: await searchGoogleAds({ ...adsTarget(account), query }), fetchedAt: AT })

const booking = (createdAt: string, utmContent: unknown): AdsBooking => ({ createdAt: new Date(createdAt), attribution: utmContent === undefined ? null : { utm_source: 'google', utm_content: utmContent } })
const BOOKINGS: AdsBooking[] = [
  booking('2026-12-10T15:00:00Z', `t2-studio-booking/${T2}`),
  // 03:30 UTC on the 11th is still the 10th in New York.
  booking('2026-12-11T03:30:00Z', 't2-studio-booking'),
  booking('2026-12-12T20:00:00Z', 't5-ai-consulting'),
  booking('2026-12-13T20:00:00Z', 'some-other-tag'),
  booking('2026-12-13T21:00:00Z', undefined),
  booking('2026-11-01T15:00:00Z', `t2-studio-booking/${T2}`),
]
function bookingsReader(bookings: AdsBooking[] = BOOKINGS) {
  const asked: { from: string; to: string }[] = []
  const reader: AdsBookingsReader = async (from, to) => {
    asked.push({ from: from.toISOString(), to: to.toISOString() })
    return bookings.filter(b => b.createdAt >= from && b.createdAt < to)
  }
  return { reader, asked }
}
const noDatabase: AdsBookingsReader = async () => {
  throw new Error("Can't reach database server at secret-host")
}

const GOOGLE = {
  '5605819790': { campaigns: ALEX_CAMPAIGNS, adGroups: ALEX_GROUPS, daily: ALEX_DAILY },
  '8018971884': { campaigns: PLAYDAY_CAMPAIGNS, adGroups: PLAYDAY_GROUPS, daily: PLAYDAY_DAILY, purchases: PLAYDAY_PURCHASES, purchasesAllTime: [purchase(undefined, 68, 16538.05)] },
}

describe('the queries', () => {
  test('the by-day read covers 93 days to today, and the purchase read names the one action', () => {
    assert.equal(adsDailyQuery(TODAY), "SELECT campaign.id, segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros FROM campaign WHERE segments.date BETWEEN '2026-09-13' AND '2026-12-15'")
    assert.equal(
      adsPurchasesQuery(playday, "segments.date BETWEEN '2026-09-13' AND '2026-12-15'", true),
      "SELECT campaign.id, segments.date, segments.conversion_action, metrics.conversions, metrics.conversions_value FROM campaign WHERE segments.date BETWEEN '2026-09-13' AND '2026-12-15' AND segments.conversion_action = 'customers/8018971884/conversionActions/7725772202'",
    )
    assert.ok(!adsPurchasesQuery(playday, 'x', true).includes('cost_micros'), 'Google refuses this segment next to cost')
    assert.throws(() => adsPurchasesQuery(alexgrant, 'x', true), 'an account with no purchase action has no purchase query')
  })

  test('the campaigns query asks whether the budget is shared', () => {
    for (const field of ['campaign_budget.explicitly_shared', 'campaign_budget.reference_count', 'campaign_budget.period']) assert.ok(adsQueries('7d').campaigns.includes(field), field)
  })
})

describe('outcomes', () => {
  test('booked calls are matched to an ad group and its campaign, on the New York day they were made', () => {
    assert.deepEqual(callEvents(BOOKINGS, ALEX_GROUPS, 'America/New_York'), [
      { campaignId: SEARCH, adGroupId: T2, date: '2026-12-10', count: 1, value: 0 },
      { campaignId: SEARCH, adGroupId: T2, date: '2026-12-10', count: 1, value: 0 },
      { campaignId: SEARCH, adGroupId: T5, date: '2026-12-12', count: 1, value: 0 },
      { campaignId: SEARCH, adGroupId: T2, date: '2026-11-01', count: 1, value: 0 },
    ])
  })

  test('a call that names an ad group id the account does not have is not counted', () => {
    assert.deepEqual(callEvents([booking('2026-12-10T15:00:00Z', 'x/123456789')], ALEX_GROUPS, 'America/New_York'), [])
  })

  test('sums keep purchases fractional to two places, and unread outcomes null', () => {
    const events = purchaseEvents(PLAYDAY_PURCHASES)
    assert.deepEqual(sumOutcome('purchases', events), { kind: 'purchases', count: 7.5, value: 1470 })
    assert.deepEqual(sumOutcome('purchases', events, '102'), { kind: 'purchases', count: 0, value: 0 })
    assert.deepEqual(sumOutcome('calls', [], SEARCH), { kind: 'calls', count: 0, value: null })
    assert.deepEqual(sumOutcome('calls', null), { kind: 'calls', count: null, value: null })
    assert.deepEqual(sumOutcome('purchases', null, '101'), { kind: 'purchases', count: null, value: null })
  })
})

describe('series', () => {
  test('missing days are filled with zeros, oldest first, and only today is partial', () => {
    const series = buildSeries('calls', 'month', TODAY, ALEX_DAILY, callEvents(BOOKINGS, ALEX_GROUPS, 'America/New_York'))
    assert.equal(series.title, 'This month')
    assert.deepEqual(series.days.map(d => d.date), days('2026-12-01', 15))
    assert.deepEqual(series.days[0], { date: '2026-12-01', cost: 0, clicks: 0, impressions: 0, outcomes: 0, partial: false })
    assert.deepEqual(series.days[8], { date: '2026-12-09', cost: 70, clicks: 7, impressions: 140, outcomes: 0, partial: false }, 'a removed campaign still counts in the account')
    assert.deepEqual(series.days[9], { date: '2026-12-10', cost: 60, clicks: 5, impressions: 100, outcomes: 2, partial: false })
    assert.deepEqual(series.days[14], { date: TODAY, cost: 17.28, clicks: 2, impressions: 29, outcomes: 0, partial: true })
    assert.deepEqual(series.days.filter(d => d.partial).map(d => d.date), [TODAY])
  })

  test('the days and title follow the range, and short or lifetime ranges chart the last 30 complete days and today', () => {
    const shape = (range: AdsRange) => {
      const { days: points, title } = buildSeries('calls', range, TODAY, ALEX_DAILY, [])
      return [points[0].date, points.at(-1)?.date, points.length, points.some(d => d.partial), title]
    }
    assert.deepEqual(shape('7d'), ['2026-12-08', '2026-12-14', 7, false, 'Last 7 days'])
    assert.deepEqual(shape('30d'), ['2026-11-15', '2026-12-14', 30, false, 'Last 30 days'])
    assert.deepEqual(shape('month'), ['2026-12-01', TODAY, 15, true, 'This month'])
    assert.deepEqual(shape('last-month'), ['2026-11-01', '2026-11-30', 30, false, 'Last month'])
    assert.deepEqual(shape('today'), ['2026-11-15', TODAY, 31, true, 'Last 30 days (the range above is too short to chart)'])
    assert.deepEqual(shape('yesterday'), ['2026-11-15', TODAY, 31, true, 'Last 30 days (the range above is too short to chart)'])
    assert.deepEqual(shape('all'), ['2026-11-15', TODAY, 31, true, 'Last 30 days (lifetime is too long to chart by day)'])
  })

  test('one campaign keeps only its own figures and outcomes', () => {
    const series = buildSeries('calls', '7d', TODAY, ALEX_DAILY, callEvents(BOOKINGS, ALEX_GROUPS, 'America/New_York'), SEARCH)
    assert.deepEqual(series.days.map(d => d.cost), [60, 60, 60, 60, 60, 60, 60])
    assert.deepEqual(series.days.map(d => d.outcomes), [0, 0, 2, 0, 1, 0, 0])
    const paused = buildSeries('calls', '7d', TODAY, ALEX_DAILY, [], SHOPIFY)
    assert.ok(paused.days.length === 7 && paused.days.every(d => d.cost === 0 && d.impressions === 0 && d.outcomes === 0))
  })

  test('outcomes that could not be read are null on every day, never zero', () => {
    const series = buildSeries('purchases', '7d', TODAY, PLAYDAY_DAILY, null)
    assert.equal(series.outcomeKind, 'purchases')
    assert.ok(series.days.every(d => d.outcomes === null && d.cost === 10))
  })
})

describe('the all-campaigns screen and the graphs, against a stand-in for Google', () => {
  const ENV = { GOOGLE_ADS_CLIENT_ID: 'id', GOOGLE_ADS_CLIENT_SECRET: 'secret', GOOGLE_ADS_REFRESH_TOKEN: 'refresh', GOOGLE_ADS_LOGIN_CUSTOMER_ID: '8381544517' }
  let saved: [string, string | undefined][] = []

  beforeEach(() => {
    saved = Object.keys(ENV).map(name => [name, process.env[name]])
    Object.assign(process.env, ENV)
    mock.method(console, 'error', () => {})
  })
  afterEach(() => {
    mock.restoreAll()
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })

  function use(failing: string[] = [], accounts: Record<string, Tables> = GOOGLE) {
    const google = fakeAds(accounts, failing)
    mock.method(globalThis, 'fetch', google.handler)
    return google
  }

  test('every campaign that is not removed, from both accounts, paused ones nobody saw included', async () => {
    use()
    const board = await readBoard('7d', viaFetch, bookingsReader().reader, NOW)
    assert.equal(board.range, '7d')
    assert.equal(board.fetchedAt, AT)
    assert.deepEqual(board.campaigns.map(c => [c.account.key, c.campaign.name, c.campaign.status]), [
      ['alexgrant', 'AG Software, US', 'ENABLED'],
      ['alexgrant', 'AG Shopify growth, US and AU', 'PAUSED'],
      ['playday', 'Tribeca Search', 'ENABLED'],
      ['playday', 'Sales Performance Max', 'PAUSED'],
    ])
    assert.deepEqual(board.campaigns.map(c => c.campaign.budgetEditable), [true, false, true, true])
    assert.deepEqual(board.accounts.map(a => [a.account.key, a.ok]), [['alexgrant', true], ['playday', true]])
  })

  test('Alex\'s account: booked calls per campaign, per ad group and for the account, and a verdict over 30 days', async () => {
    use()
    const bookings = bookingsReader()
    const board = await readBoard('7d', viaFetch, bookings.reader, NOW)
    const [search, shopify] = board.campaigns
    assert.deepEqual(search.outcome, { kind: 'calls', count: 3, value: null })
    assert.deepEqual(search.adGroups.map(g => [g.name, g.bookedCalls, g.status]), [['T5 AI consulting', 1, 'PAUSED'], ['T2 studio booking software', 2, 'ENABLED']])
    assert.deepEqual([search.verdict, search.reason], ['working', '3 calls at $200.00 each'])
    assert.deepEqual(shopify.outcome, { kind: 'calls', count: 0, value: null })
    assert.deepEqual(shopify.adGroups.map(g => [g.name, g.bookedCalls]), [['Shopify help', 0]])
    assert.deepEqual([shopify.verdict, shopify.reason], ['not-running', 'Paused'])
    assert.equal(shopify.campaign.metrics.impressions, 0)

    const account = board.accounts[0]
    assert.ok(account.ok)
    assert.deepEqual(account.outcome, { kind: 'calls', count: 3, value: null })
    assert.equal(account.totals.cost, 430, 'what the removed campaign spent is still in the total')
    assert.deepEqual(account.rules, CALL_RULES)
    assert.deepEqual([account.series.outcomeKind, account.series.title, account.series.days.length], ['calls', 'Last 7 days', 7])
    assert.deepEqual(account.series.days.map(d => d.outcomes), [0, 0, 2, 0, 1, 0, 0])
    // One read of bookings, from the start of the 93 day window to the end of today in New York.
    assert.deepEqual(bookings.asked, [{ from: '2026-09-13T04:00:00.000Z', to: '2026-12-16T05:00:00.000Z' }])
  })

  test('the verdict keeps its 30 days whatever range the figures show', async () => {
    use()
    const board = await readBoard('today', viaFetch, bookingsReader().reader, NOW)
    const search = board.campaigns[0]
    assert.deepEqual(search.outcome, { kind: 'calls', count: 0, value: null }, 'no call was booked today')
    assert.deepEqual([search.verdict, search.reason], ['working', '3 calls at $200.00 each'])
    assert.equal(board.accounts[0].ok && board.accounts[0].series.days.length, 31)
  })

  test('with no calls matched the same spend reads as not working, and fewer days shown as too early', async () => {
    use()
    const none = await readBoard('7d', viaFetch, bookingsReader([]).reader, NOW)
    assert.deepEqual([none.campaigns[0].verdict, none.campaigns[0].reason], ['not-working', '0 calls from $600.00'])

    mock.restoreAll()
    mock.method(console, 'error', () => {})
    use([], { ...GOOGLE, '5605819790': { ...GOOGLE['5605819790'], daily: ALEX_DAILY.slice(4) } })
    const early = await readBoard('7d', viaFetch, bookingsReader([]).reader, NOW)
    assert.deepEqual([early.campaigns[0].verdict, early.campaigns[0].reason], ['too-early', 'Shown on 6 days so far'])
  })

  test('when the database cannot be reached the calls are null and the verdict says so, without throwing', async () => {
    use()
    const board = await readBoard('7d', viaFetch, noDatabase, NOW)
    const [search, shopify] = board.campaigns
    assert.deepEqual(search.outcome, { kind: 'calls', count: null, value: null })
    assert.deepEqual([search.verdict, search.reason], ['too-early', 'Booked calls could not be read'])
    assert.deepEqual(search.adGroups.map(g => g.bookedCalls), [null, null])
    assert.deepEqual([shopify.verdict, shopify.reason], ['not-running', 'Paused'])
    const account = board.accounts[0]
    assert.ok(account.ok)
    assert.deepEqual(account.outcome, { kind: 'calls', count: null, value: null })
    assert.ok(account.series.days.every(d => d.outcomes === null))
    assert.equal(account.series.days[0].cost, 60, 'the spend is still charted')
    assert.equal(JSON.stringify(board).includes('secret-host'), false)
    assert.equal(board.campaigns.length, 4, 'Playday is unaffected')
  })

  test('Playday: purchases and their value from its own purchase action, as Google reports them', async () => {
    const google = use()
    const board = await readBoard('7d', viaFetch, noDatabase, NOW)
    const [tribeca, pmax] = board.campaigns.filter(c => c.account.key === 'playday')
    assert.deepEqual(tribeca.outcome, { kind: 'purchases', count: 1.5, value: 270 })
    assert.equal(tribeca.campaign.metrics.conversions, 9, 'every conversion action, as the account report shows it')
    assert.deepEqual([tribeca.verdict, tribeca.reason], ['working', '3.5 purchases worth 2.2 times the spend'])
    assert.equal(tribeca.campaign.serving, 'Limited by budget')
    assert.deepEqual(tribeca.adGroups.map(g => [g.name, g.bookedCalls]), [['Ad group 1', null]])
    assert.deepEqual([pmax.verdict, pmax.reason, pmax.adGroups.length], ['not-running', 'Paused', 0])
    assert.deepEqual(pmax.outcome, { kind: 'purchases', count: 0, value: 0 })
    const account = board.accounts[1]
    assert.ok(account.ok)
    assert.deepEqual(account.outcome, { kind: 'purchases', count: 1.5, value: 270 })
    assert.deepEqual(account.rules, PURCHASE_RULES)
    assert.deepEqual(account.series.days.map(d => d.outcomes), [0, 1, 0.5, 0, 0, 0, 0])
    assert.ok(google.of('8018971884').some(q => q.includes("segments.conversion_action = 'customers/8018971884/conversionActions/7725772202'")))
  })

  test('Playday: spend over many clicks with no purchases reads as not working', async () => {
    use([], { ...GOOGLE, '8018971884': { ...GOOGLE['8018971884'], purchases: [] } })
    const board = await readBoard('30d', viaFetch, noDatabase, NOW)
    const tribeca = board.campaigns.find(c => c.campaign.name === 'Tribeca Search')
    assert.deepEqual([tribeca?.verdict, tribeca?.reason], ['not-working', '0 purchases from $300.00 and 150 clicks'])
    assert.deepEqual(tribeca?.outcome, { kind: 'purchases', count: 0, value: 0 })
  })

  test('Playday: when the purchase read fails the purchases are null and the rest of the account stands', async () => {
    use(['segments.conversion_action'])
    const board = await readBoard('7d', viaFetch, noDatabase, NOW)
    const account = board.accounts[1]
    assert.ok(account.ok)
    assert.deepEqual(account.outcome, { kind: 'purchases', count: null, value: null })
    assert.equal(account.totals.cost, 70)
    const tribeca = board.campaigns.find(c => c.campaign.name === 'Tribeca Search')
    assert.deepEqual([tribeca?.verdict, tribeca?.reason], ['too-early', 'Purchases could not be read'])
    assert.equal(JSON.stringify(board).includes('secret detail'), false)
  })

  test('an account that cannot be read keeps its entry with the service sentence, and the other one stands', async () => {
    use(['8018971884'])
    const board = await readBoard('7d', viaFetch, bookingsReader().reader, NOW)
    assert.deepEqual(board.accounts[1], { ok: false, account: { key: 'playday', customerId: '8018971884', name: 'Playday', currency: 'USD' }, error: 'The saved Google Ads sign-in is not allowed to read this account' })
    assert.equal(board.accounts[0].ok, true)
    assert.deepEqual(board.campaigns.map(c => c.account.key), ['alexgrant', 'alexgrant'])
    assert.equal(JSON.stringify(board).includes('secret detail'), false)
  })

  test('an account that is missing its manager sign-in keeps its entry, and the other one is read', async () => {
    delete process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID
    use()
    const board = await readBoard('7d', viaFetch, bookingsReader().reader, NOW)
    assert.deepEqual(board.accounts.map(a => (a.ok ? a.account.key : a.error)), ['Google Ads is not connected', 'playday'])
  })

  test('when neither account can be read both keep their entries and there are no campaigns', async () => {
    use(['5605819790', '8018971884'])
    const board = await readBoard('7d', viaFetch, bookingsReader().reader, NOW)
    assert.deepEqual(board.accounts.map(a => a.ok), [false, false])
    assert.deepEqual(board.campaigns, [])
    assert.equal(board.fetchedAt, NOW.toISOString())
  })

  test('a cold load costs seven Google reads: three for Alex, four for Playday, and the first two of each are the report\'s own', async () => {
    const google = use()
    await readBoard('7d', viaFetch, bookingsReader().reader, NOW)
    assert.equal(google.queries.length, 7)
    assert.deepEqual(google.of('5605819790').sort(), [adsQueries('7d').campaigns, adsQueries('7d').adGroups, adsDailyQuery(TODAY)].sort())
    assert.equal(google.of('8018971884').length, 4)
    assert.ok(google.of('8018971884').includes(adsQueries('7d').campaigns) && google.of('8018971884').includes(adsQueries('7d').adGroups))
  })

  test('lifetime costs Playday one more read, for purchases the 93 days do not reach', async () => {
    const google = use()
    const board = await readBoard('all', viaFetch, bookingsReader().reader, NOW)
    assert.equal(google.of('8018971884').length, 5)
    assert.equal(google.of('5605819790').length, 3)
    const account = board.accounts[1]
    assert.deepEqual(account.ok && account.outcome, { kind: 'purchases', count: 68, value: 16538.05 })
    assert.deepEqual(board.accounts[0].ok && board.accounts[0].outcome, { kind: 'calls', count: 4, value: null }, 'the call from 1 November counts in lifetime')
    const tribeca = board.campaigns.find(c => c.campaign.name === 'Tribeca Search')
    assert.equal(tribeca?.reason, '3.5 purchases worth 2.2 times the spend', 'the verdict still covers 30 days')
  })

  test('a series for the account: two reads for either account', async () => {
    const google = use()
    const alex = await readSeries(alexgrant, '7d', undefined, viaFetch, bookingsReader().reader, NOW)
    assert.deepEqual(alex?.days.map(d => [d.cost, d.outcomes]), [[60, 0], [70, 0], [60, 2], [60, 0], [60, 1], [60, 0], [60, 0]])
    assert.deepEqual(google.of('5605819790').sort(), [adsQueries('7d').adGroups, adsDailyQuery(TODAY)].sort())
    const play = await readSeries(playday, 'all', undefined, viaFetch, noDatabase, NOW)
    assert.deepEqual([play?.outcomeKind, play?.days.length, play?.days.at(-1)?.partial, play?.days[5].outcomes], ['purchases', 31, true, 2])
    assert.equal(google.of('8018971884').length, 2, 'no lifetime purchase read for a chart')
  })

  test('a series for one campaign, none for an ad group, and the whole account for a selection that is not there', async () => {
    use()
    const bookings = bookingsReader().reader
    const search = await readSeries(alexgrant, '7d', { campaignId: SEARCH, adGroupId: null }, viaFetch, bookings, NOW)
    assert.deepEqual(search?.days.map(d => d.cost), [60, 60, 60, 60, 60, 60, 60])
    const shopify = await readSeries(alexgrant, '7d', { campaignId: SHOPIFY, adGroupId: null }, viaFetch, bookings, NOW)
    assert.ok(shopify?.days.every(d => d.cost === 0 && d.outcomes === 0))
    assert.equal(await readSeries(alexgrant, '7d', { campaignId: null, adGroupId: T2 }, viaFetch, bookings, NOW), null)
    assert.equal(await readSeries(alexgrant, '7d', { campaignId: SEARCH, adGroupId: T2 }, viaFetch, bookings, NOW), null)
    for (const scope of [{ campaignId: '424242', adGroupId: null }, { campaignId: '999', adGroupId: null }, { campaignId: "1' OR 1=1", adGroupId: null }, { campaignId: null, adGroupId: '31337' }]) {
      const whole = await readSeries(alexgrant, '7d', scope, viaFetch, bookings, NOW)
      assert.equal(whole?.days[1].cost, 70, JSON.stringify(scope))
    }
  })

  test('a series is not zero-filled from a read that failed', async () => {
    use(['segments.date, metrics'])
    await assert.rejects(readSeries(alexgrant, '7d', undefined, viaFetch, bookingsReader().reader, NOW))
    assert.deepEqual(await getAdsSeries('nobody', '7d'), { ok: false, error: 'Unknown account' })
  })
})

describe('the board without credentials', () => {
  test('says not connected once, with no network call and no database call', async t => {
    const NAMES = ['GOOGLE_ADS_CLIENT_ID', 'GOOGLE_ADS_CLIENT_SECRET', 'GOOGLE_ADS_REFRESH_TOKEN', 'GOOGLE_ADS_LOGIN_CUSTOMER_ID']
    const saved = NAMES.map(name => [name, process.env[name]] as const)
    for (const name of NAMES) delete process.env[name]
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
      throw new Error('no network in tests')
    })
    try {
      assert.deepEqual(await getAdsBoard('7d'), { ok: false, error: 'Google Ads is not connected' })
      assert.deepEqual(await getAdsSeries('alexgrant', '7d'), { ok: false, error: 'Google Ads is not connected' })
      assert.deepEqual(await getAdsSeries('playday', '30d', { campaignId: '101', adGroupId: null }), { ok: false, error: 'Google Ads is not connected' })
      assert.equal(fetchMock.mock.callCount(), 0)
    } finally {
      for (const [name, value] of saved) if (value !== undefined) process.env[name] = value
    }
  })
})
