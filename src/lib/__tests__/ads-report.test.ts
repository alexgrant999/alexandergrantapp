import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { ADS_RANGES, ADS_TABS, type AdsRange } from '@/types/ads'
import { failureKind, GoogleAdsError, readApiError, rowsFromStream, type GoogleAdsRow } from '@/lib/services/google-ads'
import {
  adGroupIdFromUtmContent,
  adGroupTags,
  adsErrorMessage,
  adsQueries,
  approvalLabel,
  biddingLabel,
  buildAccountReport,
  buildAccountSummary,
  channelLabel,
  countBookedCalls,
  editUrlFor,
  gaqlDateFilter,
  ADS_CHANGES_QUERY,
  changeTimeToIso,
  findAdsAccount,
  getAdsAccountReport,
  getAdsChanges,
  mapChange,
  mapChanges,
  getAdsOverview,
  hasActivePmax,
  listAdsAccounts,
  mapAd,
  mapAdGroup,
  mapCampaign,
  mapKeyword,
  mapLandingPages,
  mapSearchTerm,
  microsToUnits,
  pinnedPosition,
  rangeBounds,
  servingLabel,
  strengthLabel,
  stripTracking,
  sumMetrics,
  toMetrics,
  type AdsReportRows,
} from '@/lib/services/ads-report'
import { adsAccountKeySchema, adsRangeSchema, adsTabSchema } from '@/lib/validators/ads'

// Rows as searchStream returned them on 2026-12-14, cut down to a few and with the figures changed.
const SEARCH_CAMPAIGN: GoogleAdsRow = {
  campaign: {
    id: '24594727086',
    name: 'AG Software, US',
    status: 'ENABLED',
    advertisingChannelType: 'SEARCH',
    biddingStrategyType: 'TARGET_SPEND',
    targetSpend: { cpcBidCeilingMicros: '12000000' },
    primaryStatus: 'LEARNING',
    primaryStatusReasons: ['BIDDING_STRATEGY_LEARNING'],
  },
  metrics: { clicks: '18', conversions: 0, costMicros: '143520000', impressions: '347' },
  campaignBudget: { resourceName: 'customers/5605819790/campaignBudgets/16156114294', period: 'DAILY', amountMicros: '25000000' },
}
const PAUSED_CAMPAIGN: GoogleAdsRow = {
  campaign: {
    id: '24594726864',
    name: 'AG Shopify growth, US and AU',
    status: 'PAUSED',
    advertisingChannelType: 'SEARCH',
    biddingStrategyType: 'TARGET_SPEND',
    targetSpend: { cpcBidCeilingMicros: '4000000' },
    primaryStatus: 'PAUSED',
    primaryStatusReasons: ['CAMPAIGN_PAUSED', 'CAMPAIGN_PENDING', 'AD_GROUPS_PAUSED'],
  },
  metrics: { clicks: '0', conversions: 0, costMicros: '0', impressions: '0' },
  campaignBudget: { resourceName: 'customers/5605819790/campaignBudgets/16146356618', period: 'DAILY', amountMicros: '25000000' },
}
const PMAX_CAMPAIGN: GoogleAdsRow = {
  campaign: {
    id: '24289306238',
    name: 'Performance Max new site',
    status: 'ENABLED',
    advertisingChannelType: 'PERFORMANCE_MAX',
    biddingStrategyType: 'MAXIMIZE_CONVERSIONS',
    primaryStatus: 'LIMITED',
    primaryStatusReasons: ['BUDGET_CONSTRAINED'],
  },
  metrics: { clicks: '550', conversions: 2.5, costMicros: '157240000', impressions: '25830' },
  campaignBudget: { resourceName: 'customers/8018971884/campaignBudgets/15897042920', period: 'DAILY', amountMicros: '22410000' },
}
const ENDED_DEMAND_GEN: GoogleAdsRow = {
  campaign: {
    id: '24594480699',
    name: 'YouTube First Activity Free',
    status: 'PAUSED',
    advertisingChannelType: 'DEMAND_GEN',
    biddingStrategyType: 'TARGET_SPEND',
    primaryStatus: 'PAUSED',
    primaryStatusReasons: ['CAMPAIGN_PAUSED'],
    endDateTime: '2026-12-18 23:59:59',
  },
  metrics: { clicks: '434', conversions: 0, costMicros: '67660000', impressions: '23936' },
  campaignBudget: { resourceName: 'customers/8018971884/campaignBudgets/1', period: 'DAILY', amountMicros: '10000000' },
}

const campaignOf = { id: '24594727086', name: 'AG Software, US', status: 'ENABLED' }
function adGroupRow(adGroupId: string, name: string, status: string, tag: string | null, impressions: number, clicks = 0, costMicros = 0): GoogleAdsRow {
  return {
    campaign: campaignOf,
    adGroup: { id: adGroupId, name, status, type: 'SEARCH_STANDARD', ...(tag ? { urlCustomParameters: [{ key: 'adgroup', value: tag }] } : {}) },
    metrics: { impressions: String(impressions), clicks: String(clicks), costMicros: String(costMicros), conversions: 0 },
  }
}
const AD_GROUPS: GoogleAdsRow[] = [
  adGroupRow('204299130844', 'T2 studio booking software', 'ENABLED', 't2-studio-booking', 95, 5, 40_050_000),
  adGroupRow('207873344372', 'T5 AI consulting', 'ENABLED', 't5-ai-consulting', 249, 13, 103_470_000),
  adGroupRow('200433494297', 'T4 made-to-measure software', 'ENABLED', 't4-made-to-measure', 0),
  adGroupRow('201435247663', 'T10 AI automation', 'PAUSED', 't10-ai-automation', 0),
  adGroupRow('201435247999', 'T11 paused but seen', 'PAUSED', null, 4),
]

const KEYWORD: GoogleAdsRow = {
  campaign: { name: 'AG Software, US', status: 'ENABLED' },
  adGroup: { id: '207873344372', name: 'T5 AI consulting', status: 'ENABLED' },
  metrics: { clicks: '4', conversions: 0, costMicros: '32850000', impressions: '82' },
  adGroupCriterion: { status: 'ENABLED', keyword: { matchType: 'EXACT', text: 'ai automation for small business' }, criterionId: '1965968190686', qualityInfo: { qualityScore: 2 } },
}
const KEYWORD_IN_PAUSED_GROUP: GoogleAdsRow = {
  campaign: { name: 'AG Software, US', status: 'ENABLED' },
  adGroup: { id: '201435247663', name: 'T10 AI automation', status: 'PAUSED' },
  metrics: { clicks: '0', conversions: 0, costMicros: '0', impressions: '0' },
  adGroupCriterion: { status: 'ENABLED', keyword: { matchType: 'PHRASE', text: 'ai workflow automation' }, criterionId: '10041121' },
}

const SEARCH_TERM: GoogleAdsRow = {
  campaign: { name: 'AG Software, US' },
  adGroup: { id: '204299130844', name: 'T2 studio booking software' },
  metrics: { clicks: '1', conversions: 0, costMicros: '8750000', impressions: '7' },
  searchTermView: { status: 'NONE', searchTerm: 'corsizio' },
  segments: { keyword: { info: { text: 'class booking software' } } },
}
const PMAX_TERM: GoogleAdsRow = {
  campaign: { name: 'Performance Max new site' },
  metrics: { clicks: '20', conversions: 0, costMicros: '1717794', impressions: '131' },
  campaignSearchTermView: { searchTerm: 'indoor playground near me' },
}

const RSA: GoogleAdsRow = {
  campaign: { name: 'AG Software, US', status: 'ENABLED' },
  adGroup: { id: '204299130844', name: 'T2 studio booking software', status: 'ENABLED' },
  metrics: { clicks: '1', conversions: 0, costMicros: '7890000', impressions: '18' },
  adGroupAd: {
    status: 'ENABLED',
    adStrength: 'AVERAGE',
    policySummary: { reviewStatus: 'REVIEWED', approvalStatus: 'APPROVED' },
    ad: {
      id: '833778365754',
      type: 'RESPONSIVE_SEARCH_AD',
      finalUrls: ['https://alexandergrant.app/custom-booking-software-for-studios'],
      responsiveSearchAd: {
        headlines: [{ pinnedField: 'HEADLINE_1', text: 'Class booking software' }, { text: 'Classes, camps and parties' }],
        descriptions: [{ text: 'One system for bookings, payments and reminders.' }],
      },
    },
  },
}
// A Smart campaign ad comes back with no copy at all.
const BARE_AD: GoogleAdsRow = {
  campaign: { name: 'Enjoyable Art Classes', status: 'PAUSED' },
  adGroup: { id: '207902218308', name: 'Smart Campaign Managed AdGroup', status: 'ENABLED' },
  metrics: { clicks: '0', conversions: 0, costMicros: '0', impressions: '0' },
  adGroupAd: { status: 'ENABLED', ad: { id: '821800708511' }, policySummary: { reviewStatus: 'REVIEWED', approvalStatus: 'APPROVED' } },
}

const LANDING_PAGES: GoogleAdsRow[] = [
  {
    metrics: { clicks: '5', conversions: 0, costMicros: '40050000', impressions: '95' },
    landingPageView: {
      unexpandedFinalUrl:
        'https://alexandergrant.app/custom-booking-software-for-studios{ignore}?utm_source=google&utm_medium=cpc&utm_campaign={_campaign}&utm_content={_adgroup}&utm_term={keyword}',
    },
  },
  { metrics: { clicks: '0', conversions: 0, costMicros: '0', impressions: '70' }, landingPageView: { unexpandedFinalUrl: 'https://alexandergrant.app/custom-booking-software-for-studios' } },
  { metrics: { clicks: '12', conversions: 1, costMicros: '96700000', impressions: '249' }, landingPageView: { unexpandedFinalUrl: 'https://alexandergrant.app/ai-consulting-for-small-business?x=1#top' } },
]

const ACCOUNT = { key: 'alexgrant', customerId: '5605819790', name: 'Alexander Grant', currency: 'USD' }
const AT = '2026-12-14T12:00:00.000Z'

function reportRows(overrides: Partial<AdsReportRows> = {}): AdsReportRows {
  return { campaigns: [], adGroups: [], keywords: [], searchTerms: [], pmaxSearchTerms: [], ads: [], landingPages: [], ...overrides }
}

describe('accounts', () => {
  test('the two accounts, with ten digit ids and unique keys', () => {
    const accounts = listAdsAccounts()
    assert.deepEqual(accounts, [
      { key: 'alexgrant', customerId: '5605819790', name: 'Alexander Grant', currency: 'USD' },
      { key: 'playday', customerId: '8018971884', name: 'Playday', currency: 'USD' },
    ])
    assert.equal(new Set(accounts.map(a => a.key)).size, accounts.length)
    for (const a of accounts) assert.equal(adsAccountKeySchema.safeParse(a.key).success, true, a.key)
  })
})

describe('date ranges', () => {
  test('each range is a GAQL date filter, and lifetime is a fixed span', () => {
    assert.deepEqual(ADS_RANGES.map(gaqlDateFilter), [
      'segments.date DURING TODAY',
      'segments.date DURING YESTERDAY',
      'segments.date DURING LAST_7_DAYS',
      'segments.date DURING LAST_30_DAYS',
      'segments.date DURING THIS_MONTH',
      'segments.date DURING LAST_MONTH',
      "segments.date BETWEEN '2015-01-01' AND '2037-12-30'",
    ])
  })

  test('every query filters on the range and none can write', () => {
    for (const range of ADS_RANGES) {
      for (const [name, query] of Object.entries(adsQueries(range))) {
        assert.match(query, /^SELECT /, name)
        assert.ok(query.includes(gaqlDateFilter(range)), name)
        assert.doesNotMatch(query, /[;]|\b(mutate|update|remove|create)\b/i, name)
      }
    }
  })

  test('a different range is a different query, so a different cache entry', () => {
    assert.notEqual(adsQueries('7d').campaigns, adsQueries('30d').campaigns)
  })

  test('search terms are capped by clicks, 200 for Search and 100 for Performance Max, and keywords leave out negatives', () => {
    const q = adsQueries('7d')
    assert.match(q.searchTerms, /ORDER BY metrics\.clicks DESC.* LIMIT 200$/)
    assert.match(q.pmaxSearchTerms, /advertising_channel_type = 'PERFORMANCE_MAX'.* LIMIT 100$/)
    assert.match(q.keywords, /ad_group_criterion\.negative = FALSE/)
  })

  test('bounds follow the account calendar, not UTC', () => {
    // 03:30 UTC on the 14th is still the 13th in New York.
    const now = new Date('2026-12-14T03:30:00Z')
    const cases: [AdsRange, string, string][] = [
      ['today', '2026-12-13T05:00:00.000Z', '2026-12-14T05:00:00.000Z'],
      ['yesterday', '2026-12-12T05:00:00.000Z', '2026-12-13T05:00:00.000Z'],
      ['7d', '2026-12-06T05:00:00.000Z', '2026-12-13T05:00:00.000Z'],
      ['30d', '2026-11-13T05:00:00.000Z', '2026-12-13T05:00:00.000Z'],
      ['month', '2026-12-01T05:00:00.000Z', '2026-12-14T05:00:00.000Z'],
      ['last-month', '2026-11-01T04:00:00.000Z', '2026-12-01T05:00:00.000Z'],
      ['all', '2015-01-01T05:00:00.000Z', '2026-12-14T05:00:00.000Z'],
    ]
    for (const [range, from, to] of cases) {
      const bounds = rangeBounds(range, 'America/New_York', now)
      assert.equal(bounds.from.toISOString(), from, range)
      assert.equal(bounds.to.toISOString(), to, range)
    }
  })

  test('a range that crosses a clock change keeps local midnights', () => {
    const bounds = rangeBounds('30d', 'America/New_York', new Date('2026-11-20T15:00:00Z'))
    assert.equal(bounds.from.toISOString(), '2026-10-21T04:00:00.000Z')
    assert.equal(bounds.to.toISOString(), '2026-11-20T05:00:00.000Z')
  })
})

describe('money and rates', () => {
  test('micros become whole units to the cent', () => {
    assert.equal(microsToUnits('143520000'), 143.52)
    assert.equal(microsToUnits('1717794'), 1.72)
    assert.equal(microsToUnits(12_000_000), 12)
    assert.equal(microsToUnits('0'), 0)
    assert.equal(microsToUnits(undefined), 0)
    assert.equal(microsToUnits('not a number'), 0)
  })

  test('string counts are read as numbers', () => {
    assert.deepEqual(toMetrics({ clicks: '18', conversions: 0, costMicros: '143520000', impressions: '347' }), {
      impressions: 347,
      clicks: 18,
      cost: 143.52,
      conversions: 0,
      conversionValue: 0,
      ctr: 18 / 347,
      avgCpc: 7.97,
    })
  })

  test('ctr is null with no impressions and avgCpc is null with no clicks', () => {
    assert.deepEqual(toMetrics({ impressions: '0', clicks: '0', costMicros: '0', conversions: 0 }), { impressions: 0, clicks: 0, cost: 0, conversions: 0, conversionValue: 0, ctr: null, avgCpc: null })
    const seenNotClicked = toMetrics({ impressions: '70', clicks: '0', costMicros: '0', conversions: 0 })
    assert.equal(seenNotClicked.ctr, 0)
    assert.equal(seenNotClicked.avgCpc, null)
    assert.deepEqual(toMetrics(undefined), { impressions: 0, clicks: 0, cost: 0, conversions: 0, conversionValue: 0, ctr: null, avgCpc: null })
  })

  test('sums recompute the rates rather than adding them', () => {
    const total = sumMetrics([toMetrics({ impressions: '100', clicks: '10', costMicros: '10000000', conversions: 0.5 }), toMetrics({ impressions: '300', clicks: '10', costMicros: '30100000', conversions: 1 })])
    assert.deepEqual(total, { impressions: 400, clicks: 20, cost: 40.1, conversions: 1.5, conversionValue: 0, ctr: 0.05, avgCpc: 2.01 })
    assert.deepEqual(sumMetrics([]), { impressions: 0, clicks: 0, cost: 0, conversions: 0, conversionValue: 0, ctr: null, avgCpc: null })
  })

  test('cents do not drift when many rows are added', () => {
    const rows = Array.from({ length: 30 }, () => toMetrics({ impressions: '1', clicks: '1', costMicros: '100000', conversions: 0 }))
    assert.equal(sumMetrics(rows).cost, 3)
  })
})

describe('plain words', () => {
  test('channels', () => {
    assert.equal(channelLabel('SEARCH'), 'Search')
    assert.equal(channelLabel('PERFORMANCE_MAX'), 'Performance Max')
    assert.equal(channelLabel('DEMAND_GEN'), 'YouTube (Demand Gen)')
    assert.equal(channelLabel('SOME_NEW_TYPE'), 'Some new type')
    assert.equal(channelLabel(undefined), 'Unknown')
  })

  test('bidding', () => {
    assert.equal(biddingLabel('TARGET_SPEND'), 'Maximize clicks')
    assert.equal(biddingLabel('MAXIMIZE_CONVERSIONS'), 'Maximize conversions')
    assert.equal(biddingLabel('MAXIMIZE_CONVERSION_VALUE'), 'Maximize conversion value')
    assert.equal(biddingLabel('FIXED_CPM'), 'Fixed cpm')
    assert.equal(biddingLabel('UNSPECIFIED'), 'Unknown')
  })

  test('serving', () => {
    const cases: [string, string, string[], string][] = [
      ['ENABLED', 'ELIGIBLE', [], 'Serving'],
      ['ENABLED', 'LEARNING', ['BIDDING_STRATEGY_LEARNING'], 'Serving (bidding still learning)'],
      ['ENABLED', 'LIMITED', ['BUDGET_CONSTRAINED'], 'Limited by budget'],
      ['ENABLED', 'LIMITED', ['SEARCH_VOLUME_LIMITED', 'BUDGET_CONSTRAINED'], 'Limited by budget'],
      ['ENABLED', 'LIMITED', ['SOMETHING_NEW'], 'Limited'],
      ['ENABLED', 'ENDED', ['CAMPAIGN_ENDED'], 'Ended'],
      ['ENABLED', 'PENDING', ['CAMPAIGN_PENDING'], 'Scheduled to start'],
      ['ENABLED', 'NOT_ELIGIBLE', ['AD_GROUPS_PAUSED'], 'Not serving: every ad group is paused'],
      ['ENABLED', 'NOT_ELIGIBLE', ['HAS_ADS_DISAPPROVED', 'AD_GROUPS_PAUSED'], 'Not serving: ads disapproved'],
      ['ENABLED', 'MISCONFIGURED', [], 'Not serving'],
      ['PAUSED', 'PAUSED', ['CAMPAIGN_PAUSED', 'CAMPAIGN_ENDED'], 'Paused'],
      ['PAUSED', 'ENDED', [], 'Paused'],
      ['REMOVED', 'REMOVED', ['CAMPAIGN_REMOVED'], 'Removed'],
      ['ENABLED', 'SOMETHING_NEW', [], 'Unknown'],
    ]
    for (const [status, primary, reasons, expected] of cases) assert.equal(servingLabel(status, primary, reasons), expected, `${status} ${primary} ${reasons.join('+')}`)
    assert.equal(servingLabel(undefined, undefined), 'Unknown')
  })

  test('approval', () => {
    assert.equal(approvalLabel('APPROVED', 'REVIEWED'), 'Approved')
    assert.equal(approvalLabel('APPROVED_LIMITED', 'REVIEWED'), 'Limited')
    assert.equal(approvalLabel('AREA_OF_INTEREST_ONLY', 'REVIEWED'), 'Limited')
    assert.equal(approvalLabel('DISAPPROVED', 'REVIEWED'), 'Disapproved')
    assert.equal(approvalLabel('DISAPPROVED', 'UNDER_APPEAL'), 'Disapproved')
    assert.equal(approvalLabel('UNKNOWN', 'REVIEW_IN_PROGRESS'), 'Under review')
    assert.equal(approvalLabel('APPROVED', 'REVIEW_IN_PROGRESS'), 'Under review')
    assert.equal(approvalLabel(undefined, undefined), 'Unknown')
  })

  test('ad strength, null when Google gives none', () => {
    assert.equal(strengthLabel('EXCELLENT'), 'Excellent')
    assert.equal(strengthLabel('POOR'), 'Poor')
    for (const none of ['PENDING', 'NO_ADS', 'UNSPECIFIED', undefined]) assert.equal(strengthLabel(none), null)
  })

  test('pinned headline position', () => {
    assert.equal(pinnedPosition('HEADLINE_1'), 1)
    assert.equal(pinnedPosition('HEADLINE_3'), 3)
    assert.equal(pinnedPosition('DESCRIPTION_1'), null)
    assert.equal(pinnedPosition(undefined), null)
  })

  test('labels never contain a dash character the house style bans', () => {
    const labels = [channelLabel('DEMAND_GEN'), servingLabel('ENABLED', 'NOT_ELIGIBLE', ['NO_KEYWORDS']), biddingLabel('ENHANCED_CPC'), adsErrorMessage(new GoogleAdsError('quota'))]
    for (const label of labels) assert.doesNotMatch(label, /[\u2013\u2014]/)
  })
})

describe('booked calls', () => {
  test('the ad group id is read from "{_adgroup}/{adgroupid}"', () => {
    assert.equal(adGroupIdFromUtmContent('t2-studio-booking/204299130844'), '204299130844')
    assert.equal(adGroupIdFromUtmContent(' t2-studio-booking/204299130844 '), '204299130844')
    assert.equal(adGroupIdFromUtmContent('204299130844'), '204299130844')
    assert.equal(adGroupIdFromUtmContent('a/b/204299130844'), '204299130844')
  })

  test('anything else names no ad group', () => {
    for (const bad of ['', 't2-studio-booking', 't2-studio-booking/', '204299130844/t2', 'group/12', 'group/12x4567890', '{_adgroup}/{adgroupid}', null, undefined, 204299130844, {}]) {
      assert.equal(adGroupIdFromUtmContent(bad), null, String(bad))
    }
  })

  test('a tag alone is looked up among the ad groups', () => {
    const tags = adGroupTags(AD_GROUPS)
    assert.equal(tags.get('t2-studio-booking'), '204299130844')
    assert.equal(adGroupIdFromUtmContent('t2-studio-booking', tags), '204299130844')
    assert.equal(adGroupIdFromUtmContent('T2-Studio-Booking', tags), '204299130844')
    assert.equal(adGroupIdFromUtmContent('t2-studio-booking/{adgroupid}', tags), '204299130844')
    assert.equal(adGroupIdFromUtmContent('someone-elses-tag', tags), null)
  })

  test('a tag two ad groups share names neither', () => {
    const tags = adGroupTags([adGroupRow('111111111111', 'A', 'ENABLED', 'same', 1), adGroupRow('222222222222', 'B', 'ENABLED', 'same', 1), adGroupRow('333333333333', 'C', 'ENABLED', 'own', 1)])
    assert.deepEqual([...tags], [['own', '333333333333']])
  })

  test('counts per ad group and skips rows that cannot be read', () => {
    const counts = countBookedCalls(
      [
        { utm_source: 'google', utm_content: 't2-studio-booking/204299130844' },
        { utm_content: 't2-studio-booking' },
        { utm_content: 'x/207873344372' },
        { gclid: 'abc' },
        null,
        'utm_content=t2/204299130844',
        ['t2/204299130844'],
        { utm_content: 12 },
      ],
      adGroupTags(AD_GROUPS),
    )
    assert.deepEqual([...counts].sort(), [
      ['204299130844', 2],
      ['207873344372', 1],
    ])
  })
})

describe('row mapping', () => {
  test('a search campaign', () => {
    assert.deepEqual(mapCampaign(SEARCH_CAMPAIGN), {
      id: '24594727086',
      name: 'AG Software, US',
      status: 'ENABLED',
      channel: 'Search',
      serving: 'Serving (bidding still learning)',
      bidding: 'Maximize clicks',
      cpcCap: 12,
      dailyBudget: 25,
      endDate: null,
      metrics: { impressions: 347, clicks: 18, cost: 143.52, conversions: 0, conversionValue: 0, ctr: 18 / 347, avgCpc: 7.97 },
    })
  })

  test('Performance Max has no click cap, and an end date loses its time', () => {
    const pmax = mapCampaign(PMAX_CAMPAIGN)
    assert.equal(pmax.channel, 'Performance Max')
    assert.equal(pmax.cpcCap, null)
    assert.equal(pmax.serving, 'Limited by budget')
    assert.equal(pmax.metrics.conversions, 2.5)
    assert.equal(mapCampaign(ENDED_DEMAND_GEN).endDate, '2026-12-18')
  })

  test('the far future date Google uses for "no end" is null, and so is a budget that is not daily', () => {
    assert.equal(mapCampaign({ campaign: { endDateTime: '2037-12-30 23:59:59' } }).endDate, null)
    assert.equal(mapCampaign({ campaignBudget: { period: 'CUSTOM_PERIOD', amountMicros: '900000000' } }).dailyBudget, null)
  })

  test('an empty row maps without throwing', () => {
    const empty = mapCampaign({})
    assert.equal(empty.id, '')
    assert.equal(empty.status, 'PAUSED')
    assert.equal(empty.metrics.ctr, null)
    assert.equal(mapKeyword({}).matchType, 'BROAD')
    assert.equal(mapAd({}).finalUrl, null)
    assert.equal(mapSearchTerm({}).term, '')
  })

  test('a keyword', () => {
    assert.deepEqual(mapKeyword(KEYWORD), {
      id: '1965968190686',
      adGroupId: '207873344372',
      adGroupName: 'T5 AI consulting',
      campaignName: 'AG Software, US',
      text: 'ai automation for small business',
      matchType: 'EXACT',
      status: 'ENABLED',
      qualityScore: 2,
      metrics: { impressions: 82, clicks: 4, cost: 32.85, conversions: 0, conversionValue: 0, ctr: 4 / 82, avgCpc: 8.21 },
    })
    assert.equal(mapKeyword(KEYWORD_IN_PAUSED_GROUP).qualityScore, null)
  })

  test('a search term, and a Performance Max one with no ad group or keyword', () => {
    const term = mapSearchTerm(SEARCH_TERM)
    assert.equal(term.term, 'corsizio')
    assert.equal(term.matchedKeyword, 'class booking software')
    assert.equal(term.state, 'NONE')
    assert.deepEqual(mapSearchTerm(PMAX_TERM), {
      term: 'indoor playground near me',
      adGroupId: '',
      adGroupName: '',
      campaignName: 'Performance Max new site',
      matchedKeyword: null,
      state: 'NONE',
      metrics: { impressions: 131, clicks: 20, cost: 1.72, conversions: 0, conversionValue: 0, ctr: 20 / 131, avgCpc: 0.09 },
    })
  })

  test('search term states', () => {
    const state = (status: string) => mapSearchTerm({ searchTermView: { status } }).state
    assert.deepEqual(['ADDED', 'EXCLUDED', 'ADDED_EXCLUDED', 'NONE', 'UNKNOWN'].map(state), ['ADDED', 'EXCLUDED', 'EXCLUDED', 'NONE', 'NONE'])
  })

  test('a responsive search ad, and an ad with no copy', () => {
    const ad = mapAd(RSA)
    assert.deepEqual(ad.headlines, [
      { text: 'Class booking software', pinned: 1 },
      { text: 'Classes, camps and parties', pinned: null },
    ])
    assert.deepEqual(ad.descriptions, ['One system for bookings, payments and reminders.'])
    assert.equal(ad.finalUrl, 'https://alexandergrant.app/custom-booking-software-for-studios')
    assert.equal(ad.approval, 'Approved')
    assert.equal(ad.strength, 'Average')
    assert.equal(ad.urlEditable, true)
    const bare = mapAd(BARE_AD)
    assert.deepEqual([bare.headlines, bare.descriptions, bare.finalUrl, bare.strength, bare.urlEditable], [[], [], null, null, false])
  })

  test('a YouTube ad gives its headlines unpinned', () => {
    const ad = mapAd({ adGroupAd: { ad: { demandGenVideoResponsiveAd: { headlines: [{ text: 'First activity is free' }], descriptions: [{ text: 'Come and play.' }] } } } })
    assert.deepEqual(ad.headlines, [{ text: 'First activity is free', pinned: null }])
    assert.deepEqual(ad.descriptions, ['Come and play.'])
  })

  test('landing pages lose their tracking and merge into one row per address', () => {
    assert.equal(stripTracking('https://a.example/page{ignore}?utm_source=google'), 'https://a.example/page')
    assert.equal(stripTracking('https://a.example/page#top'), 'https://a.example/page')
    assert.deepEqual(mapLandingPages(LANDING_PAGES), [
      { url: 'https://alexandergrant.app/ai-consulting-for-small-business', editUrl: null, ads: [], metrics: { impressions: 249, clicks: 12, cost: 96.7, conversions: 1, conversionValue: 0, ctr: 12 / 249, avgCpc: 8.06 } },
      { url: 'https://alexandergrant.app/custom-booking-software-for-studios', editUrl: null, ads: [], metrics: { impressions: 165, clicks: 5, cost: 40.05, conversions: 0, conversionValue: 0, ctr: 5 / 165, avgCpc: 8.01 } },
    ])
    assert.deepEqual(mapLandingPages([{ metrics: { impressions: '4' } }]), [])
  })

  test('a landing page lists the ads that point at it and links to the editor when it is one of ours', () => {
    const pages = mapLandingPages(LANDING_PAGES, [mapAd(RSA), mapAd(BARE_AD)], 'alexandergrant.app')
    assert.deepEqual(pages.map(p => [p.url, p.editUrl, p.ads]), [
      ['https://alexandergrant.app/ai-consulting-for-small-business', '/edit/ai-consulting-for-small-business', []],
      ['https://alexandergrant.app/custom-booking-software-for-studios', '/edit/custom-booking-software-for-studios', [{ id: '833778365754', adGroupId: '204299130844', adGroupName: 'T2 studio booking software', urlEditable: true }]],
    ])
  })

  test('only our own editable pages get an editor link', () => {
    const ours = 'alexandergrant.app'
    assert.equal(editUrlFor('https://alexandergrant.app/dance-studio-software', ours), '/edit/dance-studio-software')
    assert.equal(editUrlFor('https://www.alexandergrant.app/dance-studio-software/', ours), '/edit/dance-studio-software')
    for (const url of ['https://alexandergrant.app/', 'https://alexandergrant.app/book', 'https://alexandergrant.app/dance-studio-software/extra', 'https://alexandergrant.app.evil.example/dance-studio-software', 'https://www.playday.com/dance-studio-software', 'not a url', '']) {
      assert.equal(editUrlFor(url, ours), null, url)
    }
    assert.equal(editUrlFor('https://alexandergrant.app/dance-studio-software', null), null)
  })
})

describe('summary', () => {
  test('totals cover every campaign, budget and count only the enabled ones', () => {
    const summary = buildAccountSummary(ACCOUNT, '7d', AT, [SEARCH_CAMPAIGN, PAUSED_CAMPAIGN, PMAX_CAMPAIGN, ENDED_DEMAND_GEN])
    assert.equal(summary.enabledCampaigns, 2)
    assert.equal(summary.dailyBudget, 47.41)
    assert.equal(summary.totals.impressions, 347 + 25830 + 23936)
    assert.equal(summary.totals.cost, 368.42)
    assert.equal(summary.fetchedAt, AT)
    assert.equal(summary.range, '7d')
  })

  test('a budget two enabled campaigns share is counted once', () => {
    const second: GoogleAdsRow = { ...SEARCH_CAMPAIGN, campaign: { ...SEARCH_CAMPAIGN.campaign, id: '2' } }
    assert.equal(buildAccountSummary(ACCOUNT, '7d', AT, [SEARCH_CAMPAIGN, second]).dailyBudget, 25)
  })

  test('an account with nothing in it', () => {
    const summary = buildAccountSummary(ACCOUNT, 'today', AT, [])
    assert.deepEqual([summary.enabledCampaigns, summary.dailyBudget, summary.totals.ctr], [0, 0, null])
  })
})

describe('report', () => {
  test('campaigns are the enabled ones and the ones that were seen, most spend first', () => {
    const report = buildAccountReport(ACCOUNT, '7d', AT, reportRows({ campaigns: [PAUSED_CAMPAIGN, ENDED_DEMAND_GEN, SEARCH_CAMPAIGN, PMAX_CAMPAIGN] }), null)
    assert.deepEqual(report.campaigns.map(c => c.id), ['24289306238', '24594727086', '24594480699'])
    assert.equal(report.totals.clicks, 18 + 550 + 434)
  })

  test('ad groups, keywords and ads need everything above them enabled, or impressions', () => {
    const report = buildAccountReport(ACCOUNT, '7d', AT, reportRows({ adGroups: AD_GROUPS, keywords: [KEYWORD_IN_PAUSED_GROUP, KEYWORD], ads: [BARE_AD, RSA] }), null)
    assert.deepEqual(report.adGroups.map(g => g.name), ['T5 AI consulting', 'T2 studio booking software', 'T11 paused but seen', 'T4 made-to-measure software'])
    assert.deepEqual(report.keywords.map(k => k.id), ['1965968190686'])
    assert.deepEqual(report.ads.map(a => a.id), ['833778365754'])
    assert.deepEqual(report.landingPages, [])
  })

  test('only standard Search ad groups take keywords, and only responsive search ads can have their page changed', () => {
    const report = buildAccountReport(ACCOUNT, '7d', AT, reportRows({ adGroups: AD_GROUPS }), null)
    assert.ok(report.adGroups.length > 0 && report.adGroups.every(g => g.takesKeywords))
    const group = (type: string | undefined) => mapAdGroup({ adGroup: { id: '1', type } }, null).takesKeywords
    assert.deepEqual(['SEARCH_STANDARD', 'DEMAND_GEN_VIDEO', 'SMART_CAMPAIGN_ADS', 'SEARCH_DYNAMIC_ADS', undefined].map(group), [true, false, false, false, false])
    const ad = (type: string | undefined) => mapAd({ adGroupAd: { ad: { id: '1', type } } }).urlEditable
    assert.deepEqual(['RESPONSIVE_SEARCH_AD', 'DEMAND_GEN_VIDEO_RESPONSIVE_AD', 'EXPANDED_TEXT_AD', undefined].map(ad), [true, false, false, false])
    assert.match(adsQueries('7d').adGroups, /ad_group\.type/)
    assert.match(adsQueries('7d').ads, /ad_group_ad\.ad\.type/)
  })

  test('booked calls are null without a bookings list and a count, zero included, with one', () => {
    const without = buildAccountReport(ACCOUNT, '7d', AT, reportRows({ adGroups: AD_GROUPS }), null)
    assert.ok(without.adGroups.every(g => g.bookedCalls === null))
    const withCalls = buildAccountReport(ACCOUNT, '7d', AT, reportRows({ adGroups: AD_GROUPS }), [{ utm_content: 't5-ai-consulting' }, { utm_content: 't2-studio-booking/204299130844' }, { utm_content: 't5-ai-consulting/207873344372' }])
    assert.deepEqual(withCalls.adGroups.map(g => [g.id, g.bookedCalls]), [
      ['207873344372', 2],
      ['204299130844', 1],
      ['201435247999', 0],
      ['200433494297', 0],
    ])
  })

  test('search terms: up to 200 from Search and up to 100 from Performance Max, merged by clicks', () => {
    const terms = (n: number, source: 'search' | 'pmax') =>
      Array.from({ length: n }, (_, i): GoogleAdsRow => {
        const metrics = { clicks: String(source === 'pmax' ? 1000 - i : 250 - i), impressions: '2000', costMicros: '0' }
        return source === 'pmax' ? { campaignSearchTermView: { searchTerm: `pmax ${i}` }, metrics } : { searchTermView: { searchTerm: `search ${i}`, status: 'NONE' }, adGroup: { id: '1' }, metrics }
      })
    const report = buildAccountReport(ACCOUNT, '7d', AT, reportRows({ searchTerms: terms(250, 'search'), pmaxSearchTerms: terms(150, 'pmax') }), null)
    assert.equal(report.searchTerms.length, 300)
    assert.equal(report.searchTerms.filter(t => t.adGroupId === '').length, 100)
    assert.equal(report.searchTerms.filter(t => t.adGroupId === '1').length, 200)
    assert.equal(report.searchTerms[0].term, 'pmax 0')
    assert.ok(report.searchTerms.every((t, i, all) => i === 0 || all[i - 1].metrics.clicks >= t.metrics.clicks))
    assert.ok(report.searchTerms.some(t => t.term === 'search 199'))
  })

  test('Performance Max terms are only worth a query when such a campaign was seen', () => {
    assert.equal(hasActivePmax([SEARCH_CAMPAIGN, PAUSED_CAMPAIGN]), false)
    assert.equal(hasActivePmax([SEARCH_CAMPAIGN, PMAX_CAMPAIGN]), true)
    assert.equal(hasActivePmax([{ campaign: { advertisingChannelType: 'PERFORMANCE_MAX' }, metrics: { impressions: '0' } }]), false)
  })
})

describe('the Google response', () => {
  test('rows are gathered from every batch of a stream', () => {
    const body = [{ results: [SEARCH_CAMPAIGN, PAUSED_CAMPAIGN], fieldMask: 'campaign.id', requestId: 'a' }, { results: [PMAX_CAMPAIGN] }, { fieldMask: 'campaign.id' }]
    assert.equal(rowsFromStream(body).length, 3)
    assert.deepEqual(rowsFromStream([]), [])
    assert.deepEqual(rowsFromStream({ results: [SEARCH_CAMPAIGN] }), [])
    assert.deepEqual(rowsFromStream(null), [])
  })

  test('an error body is reduced to its codes', () => {
    const body = [
      {
        error: {
          code: 400,
          message: 'Request contains an invalid argument.',
          status: 'INVALID_ARGUMENT',
          details: [{ '@type': 'type.googleapis.com/google.ads.googleads.v25.errors.GoogleAdsFailure', errors: [{ errorCode: { queryError: 'UNRECOGNIZED_FIELD' }, message: "Unrecognized field 'campaign.end_date'." }], requestId: 'req-1' }],
        },
      },
    ]
    const detail = readApiError(body)
    assert.deepEqual(detail, { status: 'INVALID_ARGUMENT', codes: ['queryError.UNRECOGNIZED_FIELD'], message: "Unrecognized field 'campaign.end_date'.", requestId: 'req-1' })
    assert.equal(failureKind(400, detail), 'failed')
    assert.deepEqual(readApiError('<html>'), { status: '', codes: [], message: '', requestId: '' })
  })

  test('failures are sorted into kinds', () => {
    const none = { status: '', codes: [], message: '', requestId: '' }
    assert.equal(failureKind(401, none), 'auth')
    assert.equal(failureKind(403, { ...none, status: 'PERMISSION_DENIED' }), 'denied')
    assert.equal(failureKind(429, none), 'quota')
    assert.equal(failureKind(400, { ...none, codes: ['quotaError.RESOURCE_EXHAUSTED'] }), 'quota')
    assert.equal(failureKind(500, none), 'failed')
  })

  test('what a page is told never carries the detail', () => {
    assert.equal(adsErrorMessage(new GoogleAdsError('not_connected')), 'Google Ads is not connected')
    const leaky = new Error('invalid_grant: refresh token 1//0abc was revoked')
    assert.equal(adsErrorMessage(leaky), adsErrorMessage(new GoogleAdsError('failed')))
    for (const kind of ['not_connected', 'auth', 'denied', 'quota', 'failed'] as const) {
      const sentence = adsErrorMessage(new GoogleAdsError(kind))
      assert.ok(sentence.length > 10 && sentence.length < 100, kind)
      assert.equal(new GoogleAdsError(kind).message.includes('1//'), false)
    }
  })
})

describe('without credentials', () => {
  const NAMES = ['GOOGLE_ADS_CLIENT_ID', 'GOOGLE_ADS_CLIENT_SECRET', 'GOOGLE_ADS_REFRESH_TOKEN', 'GOOGLE_ADS_LOGIN_CUSTOMER_ID']

  test('an unknown account is refused before anything is read', async () => {
    assert.deepEqual(await getAdsAccountReport('nobody', '7d'), { ok: false, error: 'Unknown account' })
    assert.deepEqual(await getAdsAccountReport('__proto__', '7d'), { ok: false, error: 'Unknown account' })
  })

  test('missing env says not connected, with no network call', async t => {
    const saved = NAMES.map(name => [name, process.env[name]] as const)
    for (const name of NAMES) delete process.env[name]
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
      throw new Error('no network in tests')
    })
    const silenced = t.mock.method(console, 'error', () => {})
    try {
      assert.deepEqual(await getAdsOverview('7d'), { ok: false, error: 'Google Ads is not connected' })
      assert.deepEqual(await getAdsAccountReport('alexgrant', '7d'), { ok: false, error: 'Google Ads is not connected' })
      assert.deepEqual(await getAdsAccountReport('playday', 'today'), { ok: false, error: 'Google Ads is not connected' })
      assert.equal(fetchMock.mock.callCount(), 0)
    } finally {
      for (const [name, value] of saved) if (value !== undefined) process.env[name] = value
      silenced.mock.restore()
    }
  })
})

describe('URL inputs', () => {
  test('range falls back to 7d', () => {
    for (const range of ADS_RANGES) assert.equal(adsRangeSchema.parse(range), range)
    for (const bad of [undefined, '', '90d', 'TODAY', ['7d', '30d'], 7, null]) assert.equal(adsRangeSchema.parse(bad), '7d', String(bad))
  })

  test('tab falls back to campaigns', () => {
    for (const tab of ADS_TABS) assert.equal(adsTabSchema.parse(tab), tab)
    for (const bad of [undefined, '', 'budget', ['ads'], null]) assert.equal(adsTabSchema.parse(bad), 'campaigns', String(bad))
  })

  test('an account key is a short slug', () => {
    assert.equal(adsAccountKeySchema.parse('playday'), 'playday')
    assert.equal(adsAccountKeySchema.parse(' Playday '), 'playday')
    for (const bad of ['', '-x', 'a b', '../etc', 'a'.repeat(41), 'x/y', undefined, ['playday']]) assert.equal(adsAccountKeySchema.safeParse(bad).success, false, String(bad))
  })
})

describe('change history', () => {
  const NY = 'America/New_York'
  const where = { campaign: { name: 'AG Software, US' }, adGroup: { name: 'T5 AI consulting' } }
  // Shapes as change_event returned them on 2026-12-14.
  const NEGATIVE_ADDED: GoogleAdsRow = {
    campaign: { name: 'AG Software, US' },
    adGroup: { name: 'T2 studio booking software' },
    changeEvent: {
      changeDateTime: '2026-12-12 10:20:23.387723',
      changeResourceType: 'AD_GROUP_CRITERION',
      clientType: 'GOOGLE_ADS_API',
      userEmail: 'alex@example.com',
      oldResource: { adGroupCriterion: {} },
      newResource: { adGroupCriterion: { keyword: { matchType: 'PHRASE', text: 'traccloud' }, negative: true } },
      resourceChangeOperation: 'CREATE',
      changedFields: 'adGroup,criterionId,keyword.matchType,keyword.text,negative,resourceName',
    },
  }
  const event = (changeEvent: NonNullable<GoogleAdsRow['changeEvent']>, place: Partial<GoogleAdsRow> = where): GoogleAdsRow => ({ ...place, changeEvent: { changeDateTime: '2026-12-10 15:32:25.125423', userEmail: 'alex@example.com', ...changeEvent } })

  test('the query has the date window and the limit Google insists on', () => {
    assert.match(ADS_CHANGES_QUERY, /FROM change_event WHERE change_event\.change_date_time DURING LAST_14_DAYS ORDER BY change_event\.change_date_time DESC LIMIT 100$/)
  })

  test('times are read on the account clock, in winter and in summer', () => {
    assert.equal(changeTimeToIso('2026-12-12 10:20:23.387723', NY), '2026-12-12T15:20:23.000Z')
    assert.equal(changeTimeToIso('2026-07-01 23:59:59', NY), '2026-07-02T03:59:59.000Z')
    assert.equal(changeTimeToIso('yesterday', NY), null)
    assert.equal(changeTimeToIso(undefined, NY), null)
  })

  test('a negative keyword added', () => {
    assert.deepEqual(mapChange(NEGATIVE_ADDED, NY), {
      at: '2026-12-12T15:20:23.000Z',
      who: 'alex@example.com',
      what: 'Negative keyword added',
      where: 'AG Software, US, T2 studio booking software',
      detail: 'phrase "traccloud"',
    })
  })

  test('the common changes in plain words', () => {
    const cases: [NonNullable<GoogleAdsRow['changeEvent']>, string, string | null][] = [
      [{ changeResourceType: 'AD_GROUP_CRITERION', resourceChangeOperation: 'CREATE', newResource: { adGroupCriterion: { status: 'ENABLED', keyword: { matchType: 'EXACT', text: 'ai implementation services' }, negative: false } } }, 'Keyword added', 'exact "ai implementation services"'],
      [{ changeResourceType: 'AD_GROUP_CRITERION', resourceChangeOperation: 'UPDATE', changedFields: 'status', oldResource: { adGroupCriterion: { status: 'ENABLED' } }, newResource: { adGroupCriterion: { status: 'PAUSED' } } }, 'Keyword paused', null],
      [{ changeResourceType: 'AD_GROUP_CRITERION', resourceChangeOperation: 'REMOVE', oldResource: { adGroupCriterion: { keyword: { matchType: 'EXACT', text: 'old one' } } }, newResource: {} }, 'Keyword removed', 'exact "old one"'],
      [{ changeResourceType: 'CAMPAIGN_CRITERION', resourceChangeOperation: 'CREATE', newResource: { campaignCriterion: { keyword: { matchType: 'BROAD', text: 'teen' }, negative: true } } }, 'Campaign negative keyword added', 'broad "teen"'],
      [{ changeResourceType: 'CAMPAIGN_CRITERION', resourceChangeOperation: 'CREATE', newResource: { campaignCriterion: {} } }, 'Campaign targeting added', null],
      [{ changeResourceType: 'AD_GROUP', resourceChangeOperation: 'UPDATE', changedFields: 'status', oldResource: { adGroup: { status: 'PAUSED' } }, newResource: { adGroup: { status: 'ENABLED' } } }, 'Ad group enabled', null],
      [{ changeResourceType: 'AD_GROUP', resourceChangeOperation: 'UPDATE', changedFields: 'name,urlCustomParameters', oldResource: { adGroup: { name: 'T9 old' } }, newResource: { adGroup: { name: 'T9 gymnastics' } } }, 'Ad group renamed', 'T9 old to T9 gymnastics'],
      [{ changeResourceType: 'AD_GROUP', resourceChangeOperation: 'CREATE', newResource: { adGroup: { name: 'T10 AI automation', status: 'PAUSED' } } }, 'Ad group added', 'T10 AI automation'],
      [{ changeResourceType: 'CAMPAIGN', resourceChangeOperation: 'UPDATE', changedFields: 'status', oldResource: { campaign: { status: 'ENABLED' } }, newResource: { campaign: { status: 'PAUSED' } } }, 'Campaign paused', null],
      [{ changeResourceType: 'CAMPAIGN', resourceChangeOperation: 'UPDATE', changedFields: 'targetSpend.cpcBidCeilingMicros', oldResource: { campaign: { targetSpend: { cpcBidCeilingMicros: '4000000' } } }, newResource: { campaign: { targetSpend: { cpcBidCeilingMicros: '12000000' } } } }, 'Campaign click cap changed', '4.00 to 12.00'],
      [{ changeResourceType: 'CAMPAIGN_BUDGET', resourceChangeOperation: 'UPDATE', changedFields: 'amountMicros', oldResource: { campaignBudget: { amountMicros: '10000000' } }, newResource: { campaignBudget: { amountMicros: '20000000' } } }, 'Budget changed', '10.00 to 20.00'],
      [{ changeResourceType: 'AD', resourceChangeOperation: 'UPDATE', changedFields: 'finalUrls', oldResource: { ad: { finalUrls: ['https://a.example/old'] } }, newResource: { ad: { finalUrls: ['https://a.example/new'] } } }, 'Ad landing page changed', 'https://a.example/old to https://a.example/new'],
      [{ changeResourceType: 'AD', resourceChangeOperation: 'UPDATE', changedFields: 'responsiveSearchAd.headlines', oldResource: { ad: {} }, newResource: { ad: { responsiveSearchAd: { headlines: [{ text: 'New line' }] } } } }, 'Ad text changed', 'Changed: responsive search ad headlines'],
      [{ changeResourceType: 'CAMPAIGN_ASSET', resourceChangeOperation: 'UPDATE', changedFields: 'status' }, 'Campaign asset changed', 'Changed: status'],
      [{ changeResourceType: 'SOMETHING_NEW', resourceChangeOperation: 'REMOVE' }, 'Something new removed', null],
    ]
    for (const [changeEvent, what, detail] of cases) {
      const change = mapChange(event(changeEvent), NY)
      assert.deepEqual([change?.what, change?.detail], [what, detail], what)
    }
  })

  test('a change with no email is Google\'s own, and one with no time is dropped', () => {
    assert.equal(mapChange(event({ userEmail: '', changeResourceType: 'CAMPAIGN', resourceChangeOperation: 'UPDATE' }), NY)?.who, 'Google')
    assert.equal(mapChange({ changeEvent: { changeResourceType: 'CAMPAIGN' } }, NY), null)
    assert.equal(mapChange({}, NY), null)
  })

  test('newest first, at most 100', () => {
    const older = event({ changeDateTime: '2026-12-01 09:00:00', changeResourceType: 'CAMPAIGN', resourceChangeOperation: 'UPDATE' })
    const many = Array.from({ length: 120 }, () => NEGATIVE_ADDED)
    const changes = mapChanges([older, ...many, {}], NY)
    assert.equal(changes.length, 100)
    assert.equal(mapChanges([older, NEGATIVE_ADDED], NY)[0].what, 'Negative keyword added')
  })

  test('unknown account, and no credentials', async t => {
    assert.deepEqual(await getAdsChanges('nobody'), { ok: false, error: 'Unknown account' })
    const names = ['GOOGLE_ADS_CLIENT_ID', 'GOOGLE_ADS_CLIENT_SECRET', 'GOOGLE_ADS_REFRESH_TOKEN']
    const saved = names.map(name => [name, process.env[name]] as const)
    for (const name of names) delete process.env[name]
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
      throw new Error('no network in tests')
    })
    try {
      assert.deepEqual(await getAdsChanges('playday'), { ok: false, error: 'Google Ads is not connected' })
      assert.equal(fetchMock.mock.callCount(), 0)
    } finally {
      for (const [name, value] of saved) if (value !== undefined) process.env[name] = value
    }
  })

  test('accounts are found by key only', () => {
    assert.equal(findAdsAccount('alexgrant')?.customerId, '5605819790')
    assert.equal(findAdsAccount('alexgrant')?.ga4PropertyId, '478059970')
    assert.equal(findAdsAccount('playday')?.ga4PropertyId, null)
    for (const key of ['5605819790', 'Alexgrant', 'constructor', '']) assert.equal(findAdsAccount(key), undefined, key)
  })
})
