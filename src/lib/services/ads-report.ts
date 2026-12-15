import { revalidateTag, unstable_cache } from 'next/cache'
import { findLandingPage } from '@/components/landing/registry'
import { prisma } from '@/lib/db/prisma'
import { localParts, shiftDate, zonedTimeToUtc } from '@/lib/time'
import { GoogleAdsError, googleAdsConnected, searchGoogleAds, type GoogleAdsChangedResource, type GoogleAdsFailure, type GoogleAdsTarget, type GoogleAdsMetricsFields, type GoogleAdsRow } from '@/lib/services/google-ads'
import { adsScopeIdSchema } from '@/lib/validators/ads'
import type {
  AdsAccountRef,
  AdsAccountReport,
  AdsAdGroupRow,
  AdsAdRow,
  AdsCampaignRow,
  AdsChangeRow,
  AdsKeywordRow,
  AdsLandingPageRow,
  AdsMetrics,
  AdsOutcomeKind,
  AdsRange,
  AdsResult,
  AdsScope,
  AdsScopeInfo,
  AdsSearchTermRow,
  AdsStatus,
  AdsVerdictRules,
} from '@/types/ads'

export const ADS_CACHE_TAG = 'google-ads'
const CACHE_SECONDS = 30 * 60
const SEARCH_TERM_LIMIT = 200
// Counted apart from the Search terms, so a busy Performance Max campaign cannot crowd them out.
const PMAX_SEARCH_TERM_LIMIT = 100
const REFRESH_FLOOR_MS = 60_000

export interface AdsAccount extends AdsAccountRef {
  /** IANA zone the account reports in. Ranges and booked calls are counted on its days. */
  timeZone: string
  /** True when the sign-in reaches the account only through the manager (GOOGLE_ADS_LOGIN_CUSTOMER_ID). */
  viaManager: boolean
  /** True for a client's account: a negative keyword that would block the account's own keywords is refused, not only warned about. */
  refuseBlockingNegatives: boolean
  /** This app's own host when the account advertises it: its booked calls are in this database and its pages open in the editor. Null otherwise. */
  appHost: string | null
  /** Google Analytics property the site reports to, null when this app cannot read it. */
  ga4PropertyId: string | null
  /** Microsoft Clarity project that records the site, null when there is none. */
  clarityProjectId: string | null
  /** What the account counts as a result: calls booked on this app, or the purchases Google reports for `purchaseActionId`. */
  outcomeKind: AdsOutcomeKind
  /** The one conversion action whose conversions count as purchases, digits. Null for an account that counts calls. */
  purchaseActionId: string | null
  /** When a campaign is called working or not, over the last 30 complete days. */
  verdictRules: AdsVerdictRules
  /** The word to type before a change that lets the account spend more. Null when none is asked for (Alex's own account). */
  confirmWord: string | null
  /**
   * The most the daily budgets of the switched-on campaigns may add up to through this dashboard,
   * in the account currency. Null for no ceiling. Playday's is what its owner has authorised.
   */
  dailySpendCeiling: number | null
}

const ACCOUNTS: AdsAccount[] = [
  {
    key: 'alexgrant',
    customerId: '5605819790',
    name: 'Alexander Grant',
    currency: 'USD',
    timeZone: 'America/New_York',
    viaManager: true,
    refuseBlockingNegatives: false,
    appHost: 'alexandergrant.app',
    ga4PropertyId: '478059970',
    clarityProjectId: 'zsm6kawkcx',
    outcomeKind: 'calls',
    purchaseActionId: null,
    verdictRules: { minDaysShown: 7, minOutcomes: 3, spendWithNothing: 500, clicksWithNothing: null, maxCostPerCall: 350, minValuePerDollar: null },
    confirmWord: null,
    dailySpendCeiling: null,
  },
  {
    key: 'playday',
    customerId: '8018971884',
    name: 'Playday',
    currency: 'USD',
    timeZone: 'America/New_York',
    viaManager: false,
    refuseBlockingNegatives: true,
    appHost: null,
    ga4PropertyId: null,
    clarityProjectId: null,
    outcomeKind: 'purchases',
    // "PLAYDAY Platform (web) purchase".
    purchaseActionId: '7725772202',
    verdictRules: { minDaysShown: 7, minOutcomes: 3, spendWithNothing: 100, clicksWithNothing: 50, maxCostPerCall: null, minValuePerDollar: 2 },
    confirmWord: 'Playday',
    dailySpendCeiling: 42.41,
  },
]

export function refOf({ key, customerId, name, currency }: AdsAccount): AdsAccountRef {
  return { key, customerId, name, currency }
}

export function listAdsAccounts(): AdsAccountRef[] {
  return ACCOUNTS.map(refOf)
}

/** Every account with its full record, in the list's order. */
export function allAdsAccounts(): AdsAccount[] {
  return ACCOUNTS
}

/** The account for a key, from the fixed list above. This is the only way a customer id is ever chosen. */
export function findAdsAccount(key: string): AdsAccount | undefined {
  return ACCOUNTS.find(account => account.key === key)
}

/** Where a request for this account is sent and through which sign-in. Throws 'not_connected' when the env is missing. */
export function adsTarget(account: AdsAccount): GoogleAdsTarget {
  if (!googleAdsConnected() || (account.viaManager && !process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID)) throw new GoogleAdsError('not_connected')
  return { customerId: account.customerId, loginCustomerId: account.viaManager ? (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ?? '').replace(/-/g, '') : null }
}

const GAQL_RANGE: Record<Exclude<AdsRange, 'all'>, string> = {
  today: 'TODAY',
  yesterday: 'YESTERDAY',
  '7d': 'LAST_7_DAYS',
  '30d': 'LAST_30_DAYS',
  month: 'THIS_MONTH',
  'last-month': 'LAST_MONTH',
}

/**
 * The GAQL date filter for a range. Google reads the constants in the account's own time zone; the
 * 7 and 30 day ones end yesterday, THIS_MONTH includes today. GAQL has no constant for all time, so
 * lifetime is a fixed span wider than any account (Google accepts an end date in the future).
 */
export function gaqlDateFilter(range: AdsRange): string {
  return range === 'all' ? `segments.date BETWEEN '2015-01-01' AND '2037-12-30'` : `segments.date DURING ${GAQL_RANGE[range]}`
}

const METRICS = 'metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value'

/**
 * The WHERE condition for a selection. Its ids were matched against the account's own rows, and are
 * checked for digits once more here, the last step before they are written into a query. Google
 * refuses a filter on campaign.id or ad_group.id unless the field is also selected.
 */
function scopeCondition(scope: AdsScopeInfo, level: 'selection' | 'campaign' = 'selection'): string {
  const [field, value] = scope.adGroupId !== null && level === 'selection' ? ['ad_group.id', scope.adGroupId] : ['campaign.id', scope.campaignId]
  if (!adsScopeIdSchema.safeParse(value).success) throw new GoogleAdsError('failed')
  return ` AND ${field} = ${value}`
}

/**
 * Every query a report can run. The campaigns and ad groups ones also feed the all-campaigns screen
 * and the graphs (ads-board.ts), so the three share those cache entries. With a selection, the search term and landing page queries are narrowed to it, so their
 * limits and sums apply after the narrowing; the other four are the same with or without one.
 */
export function adsQueries(range: AdsRange, scope: AdsScopeInfo | null = null) {
  const during = gaqlDateFilter(range)
  const narrowed = scope ? scopeCondition(scope) : ''
  const live = `campaign.status != 'REMOVED' AND ad_group.status != 'REMOVED'`
  return {
    campaigns:
      `SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign.primary_status, campaign.primary_status_reasons, ` +
      `campaign.bidding_strategy_type, campaign.target_spend.cpc_bid_ceiling_micros, campaign.end_date_time, ` +
      `campaign_budget.resource_name, campaign_budget.amount_micros, campaign_budget.period, campaign_budget.explicitly_shared, campaign_budget.reference_count, ${METRICS} FROM campaign WHERE ${during}`,
    adGroups: `SELECT ad_group.id, ad_group.name, ad_group.status, ad_group.type, ad_group.url_custom_parameters, campaign.id, campaign.name, campaign.status, ${METRICS} FROM ad_group WHERE ${during} AND ${live}`,
    keywords:
      `SELECT ad_group_criterion.criterion_id, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.status, ` +
      `ad_group_criterion.quality_info.quality_score, ad_group.id, ad_group.name, ad_group.status, campaign.id, campaign.name, campaign.status, ${METRICS} ` +
      `FROM keyword_view WHERE ${during} AND ${live} AND ad_group_criterion.status != 'REMOVED' AND ad_group_criterion.negative = FALSE`,
    searchTerms:
      `SELECT search_term_view.search_term, search_term_view.status, segments.keyword.info.text, ad_group.id, ad_group.name, campaign.id, campaign.name, ${METRICS} ` +
      `FROM search_term_view WHERE ${during}${narrowed} ORDER BY metrics.clicks DESC, metrics.impressions DESC LIMIT ${SEARCH_TERM_LIMIT}`,
    // Performance Max has no ad groups, so its terms are only ever narrowed to the campaign.
    pmaxSearchTerms:
      `SELECT campaign_search_term_view.search_term, campaign.id, campaign.name, ${METRICS} FROM campaign_search_term_view ` +
      `WHERE ${during} AND campaign.advertising_channel_type = 'PERFORMANCE_MAX'${scope ? scopeCondition(scope, 'campaign') : ''} ` +
      `ORDER BY metrics.clicks DESC, metrics.impressions DESC LIMIT ${PMAX_SEARCH_TERM_LIMIT}`,
    ads:
      `SELECT ad_group_ad.ad.id, ad_group_ad.ad.type, ad_group_ad.status, ad_group_ad.ad_strength, ad_group_ad.policy_summary.approval_status, ad_group_ad.policy_summary.review_status, ` +
      `ad_group_ad.ad.final_urls, ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions, ` +
      `ad_group_ad.ad.demand_gen_multi_asset_ad.headlines, ad_group_ad.ad.demand_gen_multi_asset_ad.descriptions, ` +
      `ad_group_ad.ad.demand_gen_video_responsive_ad.headlines, ad_group_ad.ad.demand_gen_video_responsive_ad.descriptions, ` +
      `ad_group.id, ad_group.name, ad_group.status, campaign.id, campaign.name, campaign.status, ${METRICS} FROM ad_group_ad WHERE ${during} AND ${live} AND ad_group_ad.status != 'REMOVED'`,
    // Split by campaign, which loses nothing. Selecting ad_group.id would drop Performance Max pages, so only an ad group's own query does.
    landingPages: `SELECT landing_page_view.unexpanded_final_url, campaign.id, ${scope?.adGroupId ? 'ad_group.id, ' : ''}${METRICS} FROM landing_page_view WHERE ${during}${narrowed}`,
  }
}

export function microsToUnits(micros: string | number | undefined): number {
  const value = Number(micros ?? 0)
  return Number.isFinite(value) ? Math.round(value / 10_000) / 100 : 0
}

function withRates(impressions: number, clicks: number, cost: number, conversions: number, conversionValue: number): AdsMetrics {
  return {
    impressions,
    clicks,
    cost,
    conversions,
    conversionValue,
    ctr: impressions > 0 ? clicks / impressions : null,
    avgCpc: clicks > 0 ? Math.round((cost / clicks) * 100) / 100 : null,
  }
}

function count(value: string | number | undefined): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

export function toMetrics(m: GoogleAdsMetricsFields | undefined): AdsMetrics {
  return withRates(count(m?.impressions), count(m?.clicks), microsToUnits(m?.costMicros), Math.round(count(m?.conversions) * 100) / 100, Math.round(count(m?.conversionsValue) * 100) / 100)
}

export function sumMetrics(all: AdsMetrics[]): AdsMetrics {
  const total = (pick: (m: AdsMetrics) => number) => all.reduce((sum, m) => sum + pick(m), 0)
  return withRates(
    total(m => m.impressions),
    total(m => m.clicks),
    Math.round(total(m => m.cost) * 100) / 100,
    Math.round(total(m => m.conversions) * 100) / 100,
    Math.round(total(m => m.conversionValue) * 100) / 100,
  )
}

function statusOf(value: string | undefined): AdsStatus {
  return value === 'ENABLED' || value === 'REMOVED' ? value : 'PAUSED'
}

/** "TARGET_IMPRESSION_SHARE" reads "Target impression share". */
function plainEnum(value: string): string {
  const words = value.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const CHANNELS: Record<string, string> = {
  SEARCH: 'Search',
  PERFORMANCE_MAX: 'Performance Max',
  DEMAND_GEN: 'YouTube (Demand Gen)',
  VIDEO: 'YouTube (Video)',
  DISPLAY: 'Display',
  SHOPPING: 'Shopping',
  SMART: 'Smart campaign',
  LOCAL: 'Local',
  LOCAL_SERVICES: 'Local Services',
  MULTI_CHANNEL: 'App',
  HOTEL: 'Hotel',
  TRAVEL: 'Travel',
}

export function channelLabel(type: string | undefined): string {
  if (!type || type === 'UNSPECIFIED' || type === 'UNKNOWN') return 'Unknown'
  return CHANNELS[type] ?? plainEnum(type)
}

const BIDDING: Record<string, string> = {
  TARGET_SPEND: 'Maximize clicks',
  MAXIMIZE_CONVERSIONS: 'Maximize conversions',
  MAXIMIZE_CONVERSION_VALUE: 'Maximize conversion value',
  TARGET_CPA: 'Target cost per conversion',
  TARGET_ROAS: 'Target return on ad spend',
  TARGET_IMPRESSION_SHARE: 'Target impression share',
  MANUAL_CPC: 'Manual bids',
  ENHANCED_CPC: 'Manual bids with Google adjusting',
  MANUAL_CPM: 'Manual bids per thousand views',
  MANUAL_CPV: 'Manual bids per view',
}

export function biddingLabel(type: string | undefined): string {
  if (!type || type === 'UNSPECIFIED' || type === 'UNKNOWN') return 'Unknown'
  return BIDDING[type] ?? plainEnum(type)
}

// First match wins, so the order is the order of what Alex most needs to hear.
const LIMITED_REASONS: [string, string][] = [
  ['BUDGET_CONSTRAINED', 'Limited by budget'],
  ['HAS_ADS_DISAPPROVED', 'Limited: some ads disapproved'],
  ['HAS_ADS_LIMITED_BY_POLICY', 'Limited by ad policy'],
  ['HAS_ASSET_GROUPS_DISAPPROVED', 'Limited: some asset groups disapproved'],
  ['HAS_ASSET_GROUPS_LIMITED_BY_POLICY', 'Limited by ad policy'],
  ['SEARCH_VOLUME_LIMITED', 'Limited: few people search these keywords'],
  ['BIDDING_STRATEGY_CONSTRAINED', 'Limited by bidding'],
  ['BIDDING_STRATEGY_LIMITED', 'Limited by bidding'],
]

const NOT_SERVING_REASONS: [string, string][] = [
  ['HAS_ADS_DISAPPROVED', 'Not serving: ads disapproved'],
  ['HAS_ASSET_GROUPS_DISAPPROVED', 'Not serving: asset groups disapproved'],
  ['MOST_ADS_UNDER_REVIEW', 'Not serving: ads under review'],
  ['MOST_ASSET_GROUPS_UNDER_REVIEW', 'Not serving: asset groups under review'],
  ['AD_GROUPS_PAUSED', 'Not serving: every ad group is paused'],
  ['NO_AD_GROUPS', 'Not serving: no ad groups'],
  ['KEYWORDS_PAUSED', 'Not serving: every keyword is paused'],
  ['NO_KEYWORDS', 'Not serving: no keywords'],
  ['AD_GROUP_ADS_PAUSED', 'Not serving: every ad is paused'],
  ['NO_AD_GROUP_ADS', 'Not serving: no ads'],
  ['ASSET_GROUPS_PAUSED', 'Not serving: every asset group is paused'],
  ['NO_ASSET_GROUPS', 'Not serving: no asset groups'],
  ['BUDGET_MISCONFIGURED', 'Not serving: budget problem'],
  ['BIDDING_STRATEGY_MISCONFIGURED', 'Not serving: bidding problem'],
  ['MISSING_LOCATION_TARGETING', 'Not serving: no locations set'],
  ['CAMPAIGN_DRAFT', 'Not serving: still a draft'],
]

/** Why a campaign is or is not showing ads, from Google's primary status and its reasons. */
export function servingLabel(status: string | undefined, primaryStatus: string | undefined, reasons: string[] = []): string {
  if (status === 'REMOVED' || primaryStatus === 'REMOVED') return 'Removed'
  if (status === 'PAUSED' || primaryStatus === 'PAUSED') return 'Paused'
  const firstOf = (table: [string, string][]) => table.find(([reason]) => reasons.includes(reason))?.[1]
  switch (primaryStatus) {
    case 'ELIGIBLE':
      return 'Serving'
    case 'LEARNING':
      return 'Serving (bidding still learning)'
    case 'ENDED':
      return 'Ended'
    case 'PENDING':
      return 'Scheduled to start'
    case 'LIMITED':
      return firstOf(LIMITED_REASONS) ?? 'Limited'
    case 'NOT_ELIGIBLE':
    case 'MISCONFIGURED':
      return firstOf(NOT_SERVING_REASONS) ?? 'Not serving'
    default:
      return 'Unknown'
  }
}

export function approvalLabel(approvalStatus: string | undefined, reviewStatus: string | undefined): string {
  if (approvalStatus === 'DISAPPROVED') return 'Disapproved'
  if (reviewStatus === 'REVIEW_IN_PROGRESS' || reviewStatus === 'UNDER_APPEAL') return 'Under review'
  if (approvalStatus === 'APPROVED') return 'Approved'
  if (approvalStatus === 'APPROVED_LIMITED' || approvalStatus === 'AREA_OF_INTEREST_ONLY') return 'Limited'
  return 'Unknown'
}

const STRENGTH: Record<string, string> = { EXCELLENT: 'Excellent', GOOD: 'Good', AVERAGE: 'Average', POOR: 'Poor' }

export function strengthLabel(adStrength: string | undefined): string | null {
  return STRENGTH[adStrength ?? ''] ?? null
}

/** "HEADLINE_2" is 2. Null when the headline is free to move. */
export function pinnedPosition(pinnedField: string | undefined): number | null {
  const position = Number(pinnedField?.match(/^HEADLINE_([1-3])$/)?.[1])
  return position >= 1 ? position : null
}

/** A landing page address with its query string and fragment taken off. */
export function stripTracking(url: string): string {
  return url.split(/[?#{]/)[0]
}

/**
 * The ad group a saved utm_content tag names. The ads have sent two shapes: the ad group's own
 * tag with its id, "t2-studio-booking/204299130844", and the tag alone, "t2-studio-booking". An id
 * is taken as it stands; a tag is looked up in `tagToId`. Null for anything else.
 */
export function adGroupIdFromUtmContent(utmContent: unknown, tagToId: ReadonlyMap<string, string> = new Map()): string | null {
  if (typeof utmContent !== 'string') return null
  const value = utmContent.trim()
  const byId = value.match(/(?:^|\/)(\d{6,20})$/)?.[1]
  if (byId) return byId
  return tagToId.get(value.split('/')[0].trim().toLowerCase()) ?? null
}

/**
 * Each ad group's "adgroup" custom parameter (the value Google puts in place of {_adgroup}),
 * mapped to its id. A tag carried by two ad groups names neither, so it is left out.
 */
export function adGroupTags(adGroupRows: GoogleAdsRow[]): Map<string, string> {
  const tags = new Map<string, string>()
  const shared = new Set<string>()
  for (const row of adGroupRows) {
    const tag = row.adGroup?.urlCustomParameters?.find(p => p.key === 'adgroup')?.value?.trim().toLowerCase()
    const adGroupId = id(row.adGroup?.id)
    if (!tag || !adGroupId) continue
    if (tags.has(tag) && tags.get(tag) !== adGroupId) shared.add(tag)
    tags.set(tag, adGroupId)
  }
  for (const tag of shared) tags.delete(tag)
  return tags
}

/** Booked calls per ad group id, from the attribution saved on each booking. */
export function countBookedCalls(attributions: unknown[], tagToId: ReadonlyMap<string, string> = new Map()): Map<string, number> {
  const counts = new Map<string, number>()
  for (const attribution of attributions) {
    if (!attribution || typeof attribution !== 'object' || Array.isArray(attribution)) continue
    const adGroupId = adGroupIdFromUtmContent((attribution as Record<string, unknown>).utm_content, tagToId)
    if (adGroupId) counts.set(adGroupId, (counts.get(adGroupId) ?? 0) + 1)
  }
  return counts
}

/** The first and last day a range covers, both included, given today on the account's own calendar. */
export function rangeDays(range: AdsRange, today: string): { first: string; last: string } {
  const yesterday = shiftDate(today, -1)
  const monthStart = `${today.slice(0, 7)}-01`
  const lastMonthStart = `${shiftDate(monthStart, -1).slice(0, 7)}-01`
  const spans: Record<AdsRange, [string, string]> = {
    today: [today, today],
    yesterday: [yesterday, yesterday],
    '7d': [shiftDate(today, -7), yesterday],
    '30d': [shiftDate(today, -30), yesterday],
    month: [monthStart, today],
    'last-month': [lastMonthStart, shiftDate(monthStart, -1)],
    all: ['2015-01-01', today],
  }
  const [first, last] = spans[range]
  return { first, last }
}

/** The instants a range covers on the account's own calendar, matching the days Google counts. */
export function rangeBounds(range: AdsRange, timeZone: string, now: Date = new Date()): { from: Date; to: Date } {
  const { first, last } = rangeDays(range, localParts(timeZone, now).date)
  return { from: zonedTimeToUtc(first, '00:00', timeZone), to: zonedTimeToUtc(shiftDate(last, 1), '00:00', timeZone) }
}

function id(value: string | number | undefined): string {
  return value === undefined ? '' : String(value)
}

/**
 * The selection an address asks for, resolved against the account's own campaign and ad group rows.
 * An ad group id is enough and wins over a campaign id. Null (the whole account) when nothing was
 * asked, an id is not digits, or it names nothing that is in the account and not removed.
 */
export function resolveAdsScope(scope: AdsScope | null | undefined, campaignRows: GoogleAdsRow[], adGroupRows: GoogleAdsRow[]): AdsScopeInfo | null {
  const valid = (value: string | null | undefined) => (adsScopeIdSchema.safeParse(value).success ? value : null)
  const adGroupId = valid(scope?.adGroupId)
  const group = adGroupId ? adGroupRows.find(row => id(row.adGroup?.id) === adGroupId && row.adGroup?.status !== 'REMOVED') : undefined
  if (adGroupId && !group) return null
  const campaignId = group ? id(group.campaign?.id) : valid(scope?.campaignId)
  const campaign = campaignId ? campaignRows.find(row => id(row.campaign?.id) === campaignId)?.campaign : undefined
  if (!campaign || campaign.status === 'REMOVED') return null
  return {
    campaignId: id(campaign.id),
    campaignName: campaign.name ?? '',
    channel: channelLabel(campaign.advertisingChannelType),
    adGroupId: group ? id(group.adGroup?.id) : null,
    adGroupName: group ? (group.adGroup?.name ?? '') : null,
  }
}

/** Whether a selection was asked for at all, before anything is read to resolve it. */
export function asksForScope(scope: AdsScope | null | undefined): boolean {
  return adsScopeIdSchema.safeParse(scope?.adGroupId).success || adsScopeIdSchema.safeParse(scope?.campaignId).success
}

/** Whether a row belongs to the selection. A row with no ad group (a Performance Max search term) is in no ad group. */
function inScope(row: GoogleAdsRow, scope: AdsScopeInfo): boolean {
  return scope.adGroupId !== null ? id(row.adGroup?.id) === scope.adGroupId : id(row.campaign?.id) === scope.campaignId
}

export function bySpend<T extends { metrics: AdsMetrics }>(a: T, b: T): number {
  return b.metrics.cost - a.metrics.cost || b.metrics.clicks - a.metrics.clicks || b.metrics.impressions - a.metrics.impressions
}

function byClicks<T extends { metrics: AdsMetrics }>(a: T, b: T): number {
  return b.metrics.clicks - a.metrics.clicks || b.metrics.impressions - a.metrics.impressions || b.metrics.cost - a.metrics.cost
}

/** Kept when it can serve right now (itself and everything above it enabled) or it was seen in the range. */
function worthShowing(row: GoogleAdsRow, ownStatus: string | undefined): boolean {
  if (count(row.metrics?.impressions) > 0) return true
  return ownStatus === 'ENABLED' && row.campaign?.status === 'ENABLED' && (row.adGroup === undefined || row.adGroup.status === 'ENABLED')
}

/**
 * Whether the dashboard may change this budget: a daily one that only this campaign uses. Anything
 * Google did not say outright reads as not editable.
 */
export function budgetEditable(budget: GoogleAdsRow['campaignBudget']): boolean {
  return budget?.period === 'DAILY' && budget.explicitlyShared === false && count(budget.referenceCount) === 1 && budget.amountMicros !== undefined
}

export function mapCampaign(row: GoogleAdsRow): AdsCampaignRow {
  const c = row.campaign ?? {}
  const cap = microsToUnits(c.targetSpend?.cpcBidCeilingMicros)
  const endDate = c.endDateTime?.slice(0, 10) ?? null
  return {
    id: id(c.id),
    name: c.name ?? '',
    status: statusOf(c.status),
    channel: channelLabel(c.advertisingChannelType),
    serving: servingLabel(c.status, c.primaryStatus, c.primaryStatusReasons),
    bidding: biddingLabel(c.biddingStrategyType),
    cpcCap: cap > 0 ? cap : null,
    dailyBudget: row.campaignBudget?.period === 'DAILY' && row.campaignBudget.amountMicros !== undefined ? microsToUnits(row.campaignBudget.amountMicros) : null,
    // Google writes "no end date" as the last day of 2037.
    endDate: endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate) && endDate < '2037-01-01' ? endDate : null,
    budgetEditable: budgetEditable(row.campaignBudget),
    metrics: toMetrics(row.metrics),
  }
}

/**
 * Whether an ad group can hold keywords: standard Search ad groups only. YouTube (Demand Gen),
 * Smart campaign and Performance Max groups cannot. The report's takesKeywords flag and the
 * check in ads-edit.ts both call this, so what the page offers and what the service accepts agree.
 */
export function adGroupTakesKeywords(adGroupType: string | undefined): boolean {
  return adGroupType === 'SEARCH_STANDARD'
}

/** Whether an ad's landing page can be changed here: responsive search ads only. Shared with ads-edit.ts in the same way. */
export function adUrlEditable(adType: string | undefined): boolean {
  return adType === 'RESPONSIVE_SEARCH_AD'
}

export function mapAdGroup(row: GoogleAdsRow, bookedCalls: Map<string, number> | null): AdsAdGroupRow {
  const adGroupId = id(row.adGroup?.id)
  return {
    id: adGroupId,
    campaignId: id(row.campaign?.id),
    campaignName: row.campaign?.name ?? '',
    name: row.adGroup?.name ?? '',
    status: statusOf(row.adGroup?.status),
    takesKeywords: adGroupTakesKeywords(row.adGroup?.type),
    metrics: toMetrics(row.metrics),
    bookedCalls: bookedCalls ? (bookedCalls.get(adGroupId) ?? 0) : null,
  }
}

export function mapKeyword(row: GoogleAdsRow): AdsKeywordRow {
  const criterion = row.adGroupCriterion ?? {}
  const matchType = criterion.keyword?.matchType
  const score = criterion.qualityInfo?.qualityScore
  return {
    id: id(criterion.criterionId),
    adGroupId: id(row.adGroup?.id),
    adGroupName: row.adGroup?.name ?? '',
    campaignName: row.campaign?.name ?? '',
    text: criterion.keyword?.text ?? '',
    matchType: matchType === 'EXACT' || matchType === 'PHRASE' ? matchType : 'BROAD',
    status: statusOf(criterion.status),
    qualityScore: typeof score === 'number' && score >= 1 && score <= 10 ? score : null,
    metrics: toMetrics(row.metrics),
  }
}

export function mapSearchTerm(row: GoogleAdsRow): AdsSearchTermRow {
  const status = row.searchTermView?.status
  return {
    term: row.searchTermView?.searchTerm ?? row.campaignSearchTermView?.searchTerm ?? '',
    adGroupId: id(row.adGroup?.id),
    adGroupName: row.adGroup?.name ?? '',
    campaignName: row.campaign?.name ?? '',
    matchedKeyword: row.segments?.keyword?.info?.text || null,
    // A term that is both a keyword and a negative does not show, so it reads as excluded.
    state: status === 'ADDED' ? 'ADDED' : status === 'EXCLUDED' || status === 'ADDED_EXCLUDED' ? 'EXCLUDED' : 'NONE',
    metrics: toMetrics(row.metrics),
  }
}

export function mapAd(row: GoogleAdsRow): AdsAdRow {
  const adGroupAd = row.adGroupAd ?? {}
  // Only one of the three is ever set. YouTube ads have headlines but nothing to pin them to.
  const copy = adGroupAd.ad?.responsiveSearchAd ?? adGroupAd.ad?.demandGenMultiAssetAd ?? adGroupAd.ad?.demandGenVideoResponsiveAd
  return {
    id: id(adGroupAd.ad?.id),
    adGroupId: id(row.adGroup?.id),
    adGroupName: row.adGroup?.name ?? '',
    campaignName: row.campaign?.name ?? '',
    status: statusOf(adGroupAd.status),
    approval: approvalLabel(adGroupAd.policySummary?.approvalStatus, adGroupAd.policySummary?.reviewStatus),
    strength: strengthLabel(adGroupAd.adStrength),
    headlines: (copy?.headlines ?? []).map(h => ({ text: h.text ?? '', pinned: pinnedPosition(h.pinnedField) })),
    descriptions: (copy?.descriptions ?? []).map(d => d.text ?? ''),
    finalUrl: adGroupAd.ad?.finalUrls?.[0] ?? null,
    urlEditable: adUrlEditable(adGroupAd.ad?.type),
    metrics: toMetrics(row.metrics),
  }
}

/** "/edit/<slug>" when the address is one of this app's editable landing pages on `appHost`, with or without www. */
export function editUrlFor(url: string, appHost: string | null): string | null {
  if (!appHost || !URL.canParse(url)) return null
  const { hostname, pathname } = new URL(url)
  if (hostname !== appHost && hostname !== `www.${appHost}`) return null
  const page = findLandingPage(pathname.replace(/\/+$/, ''))
  return page ? `/edit${page.path}` : null
}

/** One row per address: Google reports the same page once per tracking variant. `ads` are the report's own ad rows. */
export function mapLandingPages(rows: GoogleAdsRow[], ads: AdsAdRow[] = [], appHost: string | null = null): AdsLandingPageRow[] {
  const byUrl = new Map<string, AdsMetrics[]>()
  for (const row of rows) {
    const url = stripTracking(row.landingPageView?.unexpandedFinalUrl ?? '')
    if (!url) continue
    byUrl.set(url, [...(byUrl.get(url) ?? []), toMetrics(row.metrics)])
  }
  return [...byUrl]
    .map(([url, metrics]) => ({
      url,
      editUrl: editUrlFor(url, appHost),
      ads: ads.filter(ad => ad.finalUrl !== null && stripTracking(ad.finalUrl) === url).map(ad => ({ id: ad.id, adGroupId: ad.adGroupId, adGroupName: ad.adGroupName, urlEditable: ad.urlEditable, finalUrl: ad.finalUrl })),
      metrics: sumMetrics(metrics),
    }))
    .sort(bySpend)
}

/** True when a Performance Max campaign was seen in the range, the only case its search terms are worth a query. */
export function hasActivePmax(campaignRows: GoogleAdsRow[]): boolean {
  return campaignRows.some(row => row.campaign?.advertisingChannelType === 'PERFORMANCE_MAX' && count(row.metrics?.impressions) > 0)
}

export interface AdsReportRows {
  campaigns: GoogleAdsRow[]
  adGroups: GoogleAdsRow[]
  keywords: GoogleAdsRow[]
  searchTerms: GoogleAdsRow[]
  pmaxSearchTerms: GoogleAdsRow[]
  ads: GoogleAdsRow[]
  landingPages: GoogleAdsRow[]
}

export function buildAccountReport(
  account: AdsAccountRef,
  range: AdsRange,
  fetchedAt: string,
  rows: AdsReportRows,
  /** The attribution saved on each call booked in the range; null when the account's calls are not in this database. */
  bookingAttributions: unknown[] | null,
  /** The account's appHost, for the editor links. */
  appHost: string | null = null,
  /**
   * The selection to narrow to, as resolveAdsScope gave it. `rows` are still the whole account's,
   * except where a list was read for the selection alone; every list is narrowed here either way.
   */
  scope: AdsScopeInfo | null = null,
): AdsAccountReport {
  const within = (row: GoogleAdsRow) => scope === null || inScope(row, scope)
  const ads = rows.ads
    .filter(row => within(row) && worthShowing(row, row.adGroupAd?.status))
    .map(mapAd)
    .sort(bySpend)
  // From every ad group, selected or not: a tag two ad groups share names neither.
  const bookedCalls = bookingAttributions ? countBookedCalls(bookingAttributions, adGroupTags(rows.adGroups)) : null
  const campaigns = scope ? rows.campaigns.filter(row => id(row.campaign?.id) === scope.campaignId) : rows.campaigns
  const adGroups = rows.adGroups.filter(within)
  return {
    account,
    range,
    fetchedAt,
    scope,
    totals: sumMetrics((scope?.adGroupId ? adGroups : campaigns).map(row => toMetrics(row.metrics))),
    // The selected campaign or ad group is listed whatever its state.
    campaigns: campaigns
      .filter(row => scope !== null || row.campaign?.status === 'ENABLED' || count(row.metrics?.impressions) > 0)
      .map(mapCampaign)
      .sort(bySpend),
    adGroups: adGroups
      .filter(row => Boolean(scope?.adGroupId) || worthShowing(row, row.adGroup?.status))
      .map(row => mapAdGroup(row, bookedCalls))
      .sort(bySpend),
    keywords: rows.keywords
      .filter(row => within(row) && worthShowing(row, row.adGroupCriterion?.status))
      .map(mapKeyword)
      .sort(bySpend),
    searchTerms: [...rows.searchTerms.filter(within).slice(0, SEARCH_TERM_LIMIT), ...rows.pmaxSearchTerms.filter(within).slice(0, PMAX_SEARCH_TERM_LIMIT)].map(mapSearchTerm).sort(byClicks),
    ads,
    landingPages: mapLandingPages(rows.landingPages.filter(within), ads, appHost),
  }
}

const CHANGES_DAYS = 14
const CHANGES_LIMIT = 100

/** Google refuses a change_event query without a date window and a LIMIT. With a selection, the limit applies after the narrowing. */
export function adsChangesQuery(scope: AdsScopeInfo | null = null): string {
  return (
    `SELECT change_event.change_date_time, change_event.user_email, change_event.client_type, change_event.change_resource_type, ` +
    `change_event.resource_change_operation, change_event.changed_fields, change_event.old_resource, change_event.new_resource, campaign.id, campaign.name, ad_group.id, ad_group.name ` +
    `FROM change_event WHERE change_event.change_date_time DURING LAST_${CHANGES_DAYS}_DAYS${scope ? scopeCondition(scope) : ''} ORDER BY change_event.change_date_time DESC LIMIT ${CHANGES_LIMIT}`
  )
}

export const ADS_CHANGES_QUERY = adsChangesQuery()

/** Google's "2026-12-12 10:20:23.387723", on the account's clock, as an ISO instant. Null when it cannot be read. */
export function changeTimeToIso(changeDateTime: string | undefined, timeZone: string): string | null {
  const parts = changeDateTime?.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}):(\d{2})/)
  if (!parts) return null
  const minute = zonedTimeToUtc(parts[1], parts[2], timeZone)
  return Number.isNaN(minute.getTime()) ? null : new Date(minute.getTime() + Number(parts[3]) * 1000).toISOString()
}

const CHANGED_THINGS: Record<string, string> = {
  AD: 'Ad',
  AD_GROUP_AD: 'Ad',
  AD_GROUP: 'Ad group',
  CAMPAIGN: 'Campaign',
  CAMPAIGN_BUDGET: 'Budget',
  AD_GROUP_CRITERION: 'Ad group targeting',
  CAMPAIGN_CRITERION: 'Campaign targeting',
  ASSET: 'Asset',
  CAMPAIGN_ASSET: 'Campaign asset',
  AD_GROUP_ASSET: 'Ad group asset',
  CUSTOMER_ASSET: 'Account asset',
  ASSET_SET: 'Asset set',
  ASSET_GROUP: 'Asset group',
  AD_GROUP_BID_MODIFIER: 'Ad group bid adjustment',
  CAMPAIGN_ASSET_SET: 'Campaign asset set',
}

function statusVerb(oldStatus: string | undefined, newStatus: string | undefined): string | null {
  if (!newStatus || oldStatus === newStatus) return null
  return newStatus === 'PAUSED' ? 'paused' : newStatus === 'ENABLED' ? 'enabled' : newStatus === 'REMOVED' ? 'removed' : null
}

function keywordWords(keyword: { text?: string; matchType?: string } | undefined): string | null {
  return keyword?.text ? `${(keyword.matchType ?? '').toLowerCase()} "${keyword.text}"`.trim() : null
}

function money(micros: string | number | undefined): string | null {
  return micros === undefined ? null : microsToUnits(micros).toFixed(2)
}

function fromTo(before: string | null | undefined, after: string | null | undefined): string | null {
  if (!after || before === after) return null
  return before ? `${before} to ${after}` : after
}

/** "keyword.matchType,resourceName,status" reads "keyword match type, status". Ids and resource names say nothing to a reader. */
function fieldWords(changedFields: string | undefined): string | null {
  const words = (changedFields ?? '')
    .split(',')
    .map(field => field.trim())
    .filter(field => field && !/^(resourceName|id|criterionId|adGroup|campaign)$/.test(field))
    .map(field => field.replace(/\./g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())
  return words.length > 0 ? `Changed: ${words.slice(0, 6).join(', ')}${words.length > 6 ? ' and more' : ''}` : null
}

function changeWords(type: string, operation: string, before: GoogleAdsChangedResource, after: GoogleAdsChangedResource, changedFields: string | undefined): { what: string; detail: string | null } {
  const ending = operation === 'CREATE' ? 'added' : operation === 'REMOVE' ? 'removed' : 'changed'
  const fallback = operation === 'UPDATE' ? fieldWords(changedFields) : null

  if (type === 'AD_GROUP_CRITERION' || type === 'CAMPAIGN_CRITERION') {
    const [was, now] = type === 'AD_GROUP_CRITERION' ? [before.adGroupCriterion, after.adGroupCriterion] : [before.campaignCriterion, after.campaignCriterion]
    const keyword = now?.keyword ?? was?.keyword
    const isKeyword = keyword !== undefined || changedFields === 'status'
    if (!isKeyword) return { what: `${CHANGED_THINGS[type]} ${ending}`, detail: fallback }
    const thing = (now?.negative ?? was?.negative) ? (type === 'CAMPAIGN_CRITERION' ? 'Campaign negative keyword' : 'Negative keyword') : 'Keyword'
    const verb = type === 'AD_GROUP_CRITERION' ? statusVerb(before.adGroupCriterion?.status, after.adGroupCriterion?.status) : null
    if (operation === 'UPDATE' && verb) return { what: `${thing} ${verb}`, detail: keywordWords(keyword) }
    return { what: `${thing} ${ending}`, detail: keywordWords(keyword) ?? fallback }
  }
  if (type === 'CAMPAIGN' || type === 'AD_GROUP' || type === 'AD_GROUP_AD') {
    const [was, now] = type === 'CAMPAIGN' ? [before.campaign, after.campaign] : type === 'AD_GROUP' ? [before.adGroup, after.adGroup] : [before.adGroupAd, after.adGroupAd]
    const thing = CHANGED_THINGS[type]
    const verb = operation === 'UPDATE' ? statusVerb(was?.status, now?.status) : null
    if (verb) return { what: `${thing} ${verb}`, detail: null }
    const cap = type === 'CAMPAIGN' ? fromTo(money(before.campaign?.targetSpend?.cpcBidCeilingMicros), money(after.campaign?.targetSpend?.cpcBidCeilingMicros)) : null
    if (operation === 'UPDATE' && cap) return { what: 'Campaign click cap changed', detail: cap }
    const names = type === 'AD_GROUP_AD' ? null : fromTo((was as { name?: string } | undefined)?.name, (now as { name?: string } | undefined)?.name)
    if (operation === 'UPDATE' && names) return { what: `${thing} renamed`, detail: names }
    return { what: `${thing} ${ending}`, detail: operation === 'CREATE' ? ((now as { name?: string } | undefined)?.name ?? null) : fallback }
  }
  if (type === 'CAMPAIGN_BUDGET') return { what: `Budget ${ending}`, detail: fromTo(money(before.campaignBudget?.amountMicros), money(after.campaignBudget?.amountMicros)) ?? fallback }
  if (type === 'AD') {
    const urls = fromTo(before.ad?.finalUrls?.[0], after.ad?.finalUrls?.[0])
    if (urls) return { what: 'Ad landing page changed', detail: urls }
    if (operation === 'UPDATE' && after.ad?.responsiveSearchAd) return { what: 'Ad text changed', detail: fallback }
    return { what: `Ad ${ending}`, detail: fallback }
  }
  return { what: `${CHANGED_THINGS[type] ?? plainEnum(type || 'SOMETHING')} ${ending}`, detail: fallback }
}

/** One change in plain words. Null when Google gave no usable time. */
export function mapChange(row: GoogleAdsRow, timeZone: string): AdsChangeRow | null {
  const event = row.changeEvent ?? {}
  const at = changeTimeToIso(event.changeDateTime, timeZone)
  if (!at) return null
  const { what, detail } = changeWords(event.changeResourceType ?? '', event.resourceChangeOperation ?? '', event.oldResource ?? {}, event.newResource ?? {}, event.changedFields)
  return {
    at,
    who: event.userEmail || 'Google',
    what,
    where: [row.campaign?.name, row.adGroup?.name].filter(Boolean).join(', '),
    detail: detail ? detail.slice(0, 300) : null,
  }
}

export function mapChanges(rows: GoogleAdsRow[], timeZone: string): AdsChangeRow[] {
  return rows
    .flatMap(row => mapChange(row, timeZone) ?? [])
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, CHANGES_LIMIT)
}

const ERROR_SENTENCES: Record<GoogleAdsFailure, string> = {
  not_connected: 'Google Ads is not connected',
  auth: 'The Google Ads sign-in has stopped working and needs to be connected again',
  denied: 'The saved Google Ads sign-in is not allowed to read this account',
  quota: 'Google Ads has had its daily limit of requests, try again later',
  failed: 'Google Ads could not be read just now, try again in a few minutes',
}

/** The sentence a page may show. Never Google's own words. */
export function adsErrorMessage(err: unknown): string {
  return ERROR_SENTENCES[err instanceof GoogleAdsError ? err.kind : 'failed']
}

/** One Google read: the rows and when they were fetched. */
export interface AdsRead {
  rows: GoogleAdsRow[]
  fetchedAt: string
}

/**
 * How the loaders below get their rows: one query for one account. The services pass the cached
 * reader; the tests pass one that goes straight to a stand-in for Google.
 */
export type AdsReader = (account: AdsAccount, query: string) => Promise<AdsRead>

// The arguments are the cache key: customer id, sign-in route, query (which holds the range and any selection) and the half hour.
const cachedSearch = unstable_cache(
  async (customerId: string, loginCustomerId: string | null, query: string, _halfHour: number): Promise<AdsRead> => ({
    rows: await searchGoogleAds({ customerId, loginCustomerId, query }),
    fetchedAt: new Date().toISOString(),
  }),
  ['google-ads-search'],
  { tags: [ADS_CACHE_TAG], revalidate: CACHE_SECONDS },
)

/**
 * One cached Google read. The half hour is part of the key, so an entry is never older than 30
 * minutes: unstable_cache on its own would hand a dynamic page a stale entry of any age once and
 * refresh behind it, which would show yesterday's figures under "today" on the first visit of the day.
 */
export const cachedAdsRead: AdsReader = async (account, query) => {
  const { customerId, loginCustomerId } = adsTarget(account)
  return cachedSearch(customerId, loginCustomerId, query, Math.floor(Date.now() / (CACHE_SECONDS * 1000)))
}

function oldest(reads: AdsRead[]): string {
  return reads.map(r => r.fetchedAt).sort()[0]
}

/**
 * A list that Google cuts off at `limit`. When the whole account's rows come in under the limit they
 * are all there is, so narrowing them in memory gives the same answer and costs no request (that
 * entry is usually cached already). At the limit, the selection gets its own query.
 */
async function readLimited(account: AdsAccount, readRows: AdsReader, whole: string, narrowed: string | null, limit: number): Promise<AdsRead> {
  const all = await readRows(account, whole)
  return narrowed === null || all.rows.length < limit ? all : readRows(account, narrowed)
}

/**
 * The attribution saved on each call booked in the range. A moved call is a second row pointing at
 * the first, so only first bookings are read, whatever became of them. Null when the database cannot be read.
 */
async function bookingAttributions(range: AdsRange, timeZone: string): Promise<unknown[] | null> {
  const { from, to } = rangeBounds(range, timeZone)
  try {
    const bookings = await prisma.callBooking.findMany({
      where: { createdAt: { gte: from, lt: to }, rescheduledFromId: null },
      select: { attribution: true },
    })
    return bookings.map(b => b.attribution)
  } catch (err) {
    console.error('[ads-report] booked calls could not be counted:', err instanceof Error ? err.message : 'unknown error')
    return null
  }
}

/**
 * The rows for a report and the selection they were read for. Throws what the reader throws.
 *
 * A selection costs no request for campaigns, ad groups, keywords and ads: those are the whole
 * account's cached rows, narrowed afterwards in buildAccountReport. Search terms are asked for again
 * only when the account's list was cut off at its limit, and landing pages only for an ad group.
 */
export async function readReportRows(account: AdsAccount, range: AdsRange, scope: AdsScope | null | undefined, readRows: AdsReader): Promise<{ rows: AdsReportRows; scope: AdsScopeInfo | null; fetchedAt: string }> {
  const queries = adsQueries(range)
  // First and alone: it decides whether the Performance Max query is needed, and a missing
  // connection fails here once instead of six times.
  const campaigns = await readRows(account, queries.campaigns)
  const none: AdsRead = { rows: [], fetchedAt: campaigns.fetchedAt }
  // A selection needs the ad groups before the rest, to learn which campaign an ad group id belongs to.
  const early = asksForScope(scope) ? await readRows(account, queries.adGroups) : null
  const info = early ? resolveAdsScope(scope, campaigns.rows, early.rows) : null
  const narrowed = info ? adsQueries(range, info) : null
  const inCampaign = info ? campaigns.rows.filter(row => id(row.campaign?.id) === info.campaignId) : campaigns.rows
  const pmaxOnly = info !== null && inCampaign.every(row => row.campaign?.advertisingChannelType === 'PERFORMANCE_MAX')

  const [adGroups, keywords, ads, searchTerms, landingPages, pmaxSearchTerms] = await Promise.all([
    early ?? readRows(account, queries.adGroups),
    readRows(account, queries.keywords),
    readRows(account, queries.ads),
    pmaxOnly ? none : readLimited(account, readRows, queries.searchTerms, narrowed?.searchTerms ?? null, SEARCH_TERM_LIMIT),
    readRows(account, info?.adGroupId && narrowed ? narrowed.landingPages : queries.landingPages),
    // Performance Max terms are an extra; the report stands without them. An ad group has none.
    !info?.adGroupId && hasActivePmax(inCampaign) ? readLimited(account, readRows, queries.pmaxSearchTerms, narrowed?.pmaxSearchTerms ?? null, PMAX_SEARCH_TERM_LIMIT).catch(() => none) : none,
  ])
  return {
    rows: {
      campaigns: campaigns.rows,
      adGroups: adGroups.rows,
      keywords: keywords.rows,
      searchTerms: searchTerms.rows,
      pmaxSearchTerms: pmaxSearchTerms.rows,
      ads: ads.rows,
      landingPages: landingPages.rows,
    },
    scope: info,
    fetchedAt: oldest([campaigns, adGroups, keywords, searchTerms, ads, landingPages, pmaxSearchTerms]),
  }
}

/**
 * One account's report, for the whole account or narrowed to a campaign or ad group. A selection
 * that is not in the account gives the whole account, with `scope` null.
 */
export async function getAdsAccountReport(key: string, range: AdsRange, scope?: AdsScope): Promise<AdsResult<AdsAccountReport>> {
  const account = findAdsAccount(key)
  if (!account) return { ok: false, error: 'Unknown account' }
  try {
    // Throws before the database is asked anything when Google Ads is not connected.
    adsTarget(account)
    const [loaded, attributions] = await Promise.all([readReportRows(account, range, scope, cachedAdsRead), account.appHost ? bookingAttributions(range, account.timeZone) : null])
    return { ok: true, data: buildAccountReport(refOf(account), range, loaded.fetchedAt, loaded.rows, attributions, account.appHost, loaded.scope) }
  } catch (err) {
    if (!(err instanceof GoogleAdsError)) console.error('[ads-report] report failed:', err instanceof Error ? err.message : 'unknown error')
    return { ok: false, error: adsErrorMessage(err) }
  }
}

// The change history has no range of its own, so a selection is resolved against the default range's
// campaign and ad group rows: the entries most likely cached, and at most two requests for every selection together.
const SCOPE_LOOKUP_RANGE: AdsRange = '7d'

/** The change history, narrowed to a selection where Google's change records name the campaign or ad group. */
export async function readChanges(account: AdsAccount, scope: AdsScope | null | undefined, readRows: AdsReader): Promise<AdsChangeRow[]> {
  const lookups = adsQueries(SCOPE_LOOKUP_RANGE)
  const info = asksForScope(scope) ? resolveAdsScope(scope, (await readRows(account, lookups.campaigns)).rows, (await readRows(account, lookups.adGroups)).rows) : null
  const { rows } = await readLimited(account, readRows, ADS_CHANGES_QUERY, info ? adsChangesQuery(info) : null, CHANGES_LIMIT)
  return mapChanges(info ? rows.filter(row => inScope(row, info)) : rows, account.timeZone)
}

/**
 * What changed over the last 14 days, newest first, at most 100, for the account or for one campaign
 * or ad group. Google can take a few minutes to list a change.
 */
export async function getAdsChanges(key: string, scope?: AdsScope): Promise<AdsResult<AdsChangeRow[]>> {
  const account = findAdsAccount(key)
  if (!account) return { ok: false, error: 'Unknown account' }
  try {
    return { ok: true, data: await readChanges(account, scope, cachedAdsRead) }
  } catch (err) {
    if (!(err instanceof GoogleAdsError)) console.error('[ads-report] changes failed:', err instanceof Error ? err.message : 'unknown error')
    return { ok: false, error: adsErrorMessage(err) }
  }
}

export interface AdGroupLookupResult {
  names: Map<string, string>
  tags: Map<string, string>
  /** The selection that was asked for, resolved; null for none or one that is not in the account. */
  scope: AdsScopeInfo | null
  /** The ad groups in the selection: the one ad group, or every ad group of the campaign. Empty without a selection. */
  adGroupIds: string[]
}

/** Ad group names, "adgroup" tags and the selection's ad groups, from an account's ad group and campaign rows. */
export function buildAdGroupLookup(adGroupRows: GoogleAdsRow[], campaignRows: GoogleAdsRow[], scope: AdsScope | null | undefined): AdGroupLookupResult {
  const info = resolveAdsScope(scope, campaignRows, adGroupRows)
  return {
    names: new Map(adGroupRows.map(row => [id(row.adGroup?.id), row.adGroup?.name ?? ''])),
    tags: adGroupTags(adGroupRows),
    scope: info,
    adGroupIds: info ? adGroupRows.filter(row => inScope(row, info)).map(row => id(row.adGroup?.id)) : [],
  }
}

/**
 * Ad group names and "adgroup" tags for an account, from the same cached reads the report uses.
 * For matching Analytics rows to ad groups, and to a selection when one is asked for. Null when
 * Google Ads cannot be read.
 */
export async function getAdGroupLookup(key: string, range: AdsRange, scope?: AdsScope): Promise<AdGroupLookupResult | null> {
  const account = findAdsAccount(key)
  if (!account) return null
  try {
    const queries = adsQueries(range)
    const [adGroups, campaigns] = await Promise.all([cachedAdsRead(account, queries.adGroups), asksForScope(scope) ? cachedAdsRead(account, queries.campaigns) : null])
    return buildAdGroupLookup(adGroups.rows, campaigns?.rows ?? [], scope)
  } catch {
    return null
  }
}

/** Drops every cached Google read at once. For after an edit, where the next read has to show the change. */
export function clearAdsCache(): void {
  revalidateTag(ADS_CACHE_TAG, { expire: 0 })
}

let lastRefreshAt = 0

/**
 * The Refresh button: drops every cached Google read so the next page load asks Google again.
 * Call from a Server Action. A refresh within a minute of the last one in this process does
 * nothing and returns false, so a held-down button cannot spend the day's quota.
 */
export function refreshAds(): boolean {
  const now = Date.now()
  if (now - lastRefreshAt < REFRESH_FLOOR_MS) return false
  clearAdsCache()
  lastRefreshAt = now
  return true
}
