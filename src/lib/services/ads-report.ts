import { revalidateTag, unstable_cache } from 'next/cache'
import { findLandingPage } from '@/components/landing/registry'
import { prisma } from '@/lib/db/prisma'
import { localParts, shiftDate, zonedTimeToUtc } from '@/lib/time'
import { GoogleAdsError, googleAdsConnected, searchGoogleAds, type GoogleAdsChangedResource, type GoogleAdsFailure, type GoogleAdsTarget, type GoogleAdsMetricsFields, type GoogleAdsRow } from '@/lib/services/google-ads'
import type {
  AdsAccountRef,
  AdsAccountReport,
  AdsAccountSummary,
  AdsAdGroupRow,
  AdsAdRow,
  AdsCampaignRow,
  AdsChangeRow,
  AdsKeywordRow,
  AdsLandingPageRow,
  AdsMetrics,
  AdsRange,
  AdsResult,
  AdsSearchTermRow,
  AdsStatus,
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
}

// One line per account.
const ACCOUNTS: AdsAccount[] = [
  { key: 'alexgrant', customerId: '5605819790', name: 'Alexander Grant', currency: 'USD', timeZone: 'America/New_York', viaManager: true, refuseBlockingNegatives: false, appHost: 'alexandergrant.app', ga4PropertyId: '478059970', clarityProjectId: 'zsm6kawkcx' },
  { key: 'playday', customerId: '8018971884', name: 'Playday', currency: 'USD', timeZone: 'America/New_York', viaManager: false, refuseBlockingNegatives: true, appHost: null, ga4PropertyId: null, clarityProjectId: null },
]

function refOf({ key, customerId, name, currency }: AdsAccount): AdsAccountRef {
  return { key, customerId, name, currency }
}

export function listAdsAccounts(): AdsAccountRef[] {
  return ACCOUNTS.map(refOf)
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

/** Every query a report can run. The campaigns one also feeds the overview, so the two share a cache entry. */
export function adsQueries(range: AdsRange) {
  const during = gaqlDateFilter(range)
  const live = `campaign.status != 'REMOVED' AND ad_group.status != 'REMOVED'`
  return {
    campaigns:
      `SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign.primary_status, campaign.primary_status_reasons, ` +
      `campaign.bidding_strategy_type, campaign.target_spend.cpc_bid_ceiling_micros, campaign.end_date_time, ` +
      `campaign_budget.resource_name, campaign_budget.amount_micros, campaign_budget.period, ${METRICS} FROM campaign WHERE ${during}`,
    adGroups: `SELECT ad_group.id, ad_group.name, ad_group.status, ad_group.type, ad_group.url_custom_parameters, campaign.id, campaign.name, campaign.status, ${METRICS} FROM ad_group WHERE ${during} AND ${live}`,
    keywords:
      `SELECT ad_group_criterion.criterion_id, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.status, ` +
      `ad_group_criterion.quality_info.quality_score, ad_group.id, ad_group.name, ad_group.status, campaign.name, campaign.status, ${METRICS} ` +
      `FROM keyword_view WHERE ${during} AND ${live} AND ad_group_criterion.status != 'REMOVED' AND ad_group_criterion.negative = FALSE`,
    searchTerms:
      `SELECT search_term_view.search_term, search_term_view.status, segments.keyword.info.text, ad_group.id, ad_group.name, campaign.name, ${METRICS} ` +
      `FROM search_term_view WHERE ${during} ORDER BY metrics.clicks DESC, metrics.impressions DESC LIMIT ${SEARCH_TERM_LIMIT}`,
    pmaxSearchTerms:
      `SELECT campaign_search_term_view.search_term, campaign.name, ${METRICS} FROM campaign_search_term_view ` +
      `WHERE ${during} AND campaign.advertising_channel_type = 'PERFORMANCE_MAX' ORDER BY metrics.clicks DESC, metrics.impressions DESC LIMIT ${PMAX_SEARCH_TERM_LIMIT}`,
    ads:
      `SELECT ad_group_ad.ad.id, ad_group_ad.ad.type, ad_group_ad.status, ad_group_ad.ad_strength, ad_group_ad.policy_summary.approval_status, ad_group_ad.policy_summary.review_status, ` +
      `ad_group_ad.ad.final_urls, ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions, ` +
      `ad_group_ad.ad.demand_gen_multi_asset_ad.headlines, ad_group_ad.ad.demand_gen_multi_asset_ad.descriptions, ` +
      `ad_group_ad.ad.demand_gen_video_responsive_ad.headlines, ad_group_ad.ad.demand_gen_video_responsive_ad.descriptions, ` +
      `ad_group.id, ad_group.name, ad_group.status, campaign.name, campaign.status, ${METRICS} FROM ad_group_ad WHERE ${during} AND ${live} AND ad_group_ad.status != 'REMOVED'`,
    landingPages: `SELECT landing_page_view.unexpanded_final_url, ${METRICS} FROM landing_page_view WHERE ${during}`,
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

/** The instants a range covers on the account's own calendar, matching the days Google counts. */
export function rangeBounds(range: AdsRange, timeZone: string, now: Date = new Date()): { from: Date; to: Date } {
  const today = localParts(timeZone, now).date
  const tomorrow = shiftDate(today, 1)
  const monthStart = `${today.slice(0, 7)}-01`
  const lastMonthStart = `${shiftDate(monthStart, -1).slice(0, 7)}-01`
  const spans: Record<AdsRange, [string, string]> = {
    today: [today, tomorrow],
    yesterday: [shiftDate(today, -1), today],
    '7d': [shiftDate(today, -7), today],
    '30d': [shiftDate(today, -30), today],
    month: [monthStart, tomorrow],
    'last-month': [lastMonthStart, monthStart],
    all: ['2015-01-01', tomorrow],
  }
  const [firstDay, dayAfterLast] = spans[range]
  return { from: zonedTimeToUtc(firstDay, '00:00', timeZone), to: zonedTimeToUtc(dayAfterLast, '00:00', timeZone) }
}

function id(value: string | number | undefined): string {
  return value === undefined ? '' : String(value)
}

function bySpend<T extends { metrics: AdsMetrics }>(a: T, b: T): number {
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
      ads: ads.filter(ad => ad.finalUrl !== null && stripTracking(ad.finalUrl) === url).map(ad => ({ id: ad.id, adGroupId: ad.adGroupId, adGroupName: ad.adGroupName, urlEditable: ad.urlEditable })),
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

export function buildAccountSummary(account: AdsAccountRef, range: AdsRange, fetchedAt: string, campaignRows: GoogleAdsRow[]): AdsAccountSummary {
  const enabled = campaignRows.filter(row => row.campaign?.status === 'ENABLED')
  // A budget shared by several campaigns is one pot of money, counted once.
  const budgets = new Map<string, number>()
  for (const row of enabled) {
    const budget = row.campaignBudget
    if (budget?.period !== 'DAILY') continue
    budgets.set(budget.resourceName ?? `campaign-${id(row.campaign?.id)}`, microsToUnits(budget.amountMicros))
  }
  return {
    account,
    range,
    totals: sumMetrics(campaignRows.map(row => toMetrics(row.metrics))),
    enabledCampaigns: enabled.length,
    dailyBudget: Math.round([...budgets.values()].reduce((sum, amount) => sum + amount, 0) * 100) / 100,
    fetchedAt,
  }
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
): AdsAccountReport {
  const ads = rows.ads
    .filter(row => worthShowing(row, row.adGroupAd?.status))
    .map(mapAd)
    .sort(bySpend)
  const bookedCalls = bookingAttributions ? countBookedCalls(bookingAttributions, adGroupTags(rows.adGroups)) : null
  return {
    account,
    range,
    fetchedAt,
    totals: sumMetrics(rows.campaigns.map(row => toMetrics(row.metrics))),
    campaigns: rows.campaigns
      .filter(row => row.campaign?.status === 'ENABLED' || count(row.metrics?.impressions) > 0)
      .map(mapCampaign)
      .sort(bySpend),
    adGroups: rows.adGroups
      .filter(row => worthShowing(row, row.adGroup?.status))
      .map(row => mapAdGroup(row, bookedCalls))
      .sort(bySpend),
    keywords: rows.keywords
      .filter(row => worthShowing(row, row.adGroupCriterion?.status))
      .map(mapKeyword)
      .sort(bySpend),
    searchTerms: [...rows.searchTerms.slice(0, SEARCH_TERM_LIMIT), ...rows.pmaxSearchTerms.slice(0, PMAX_SEARCH_TERM_LIMIT)].map(mapSearchTerm).sort(byClicks),
    ads,
    landingPages: mapLandingPages(rows.landingPages, ads, appHost),
  }
}

const CHANGES_DAYS = 14
const CHANGES_LIMIT = 100

/** Google refuses a change_event query without a date window and a LIMIT. */
export const ADS_CHANGES_QUERY =
  `SELECT change_event.change_date_time, change_event.user_email, change_event.client_type, change_event.change_resource_type, ` +
  `change_event.resource_change_operation, change_event.changed_fields, change_event.old_resource, change_event.new_resource, campaign.name, ad_group.name ` +
  `FROM change_event WHERE change_event.change_date_time DURING LAST_${CHANGES_DAYS}_DAYS ORDER BY change_event.change_date_time DESC LIMIT ${CHANGES_LIMIT}`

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

interface CachedRead {
  rows: GoogleAdsRow[]
  fetchedAt: string
}

// The arguments are the cache key: customer id, sign-in route, query (which holds the range) and the half hour.
const cachedSearch = unstable_cache(
  async (customerId: string, loginCustomerId: string | null, query: string, _halfHour: number): Promise<CachedRead> => ({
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
async function read(account: AdsAccount, query: string): Promise<CachedRead> {
  const { customerId, loginCustomerId } = adsTarget(account)
  return cachedSearch(customerId, loginCustomerId, query, Math.floor(Date.now() / (CACHE_SECONDS * 1000)))
}

function oldest(reads: CachedRead[]): string {
  return reads.map(r => r.fetchedAt).sort()[0]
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

export async function getAdsOverview(range: AdsRange): Promise<AdsResult<AdsAccountSummary[]>> {
  const query = adsQueries(range).campaigns
  const settled = await Promise.allSettled(
    ACCOUNTS.map(async account => {
      const { rows, fetchedAt } = await read(account, query)
      return buildAccountSummary(refOf(account), range, fetchedAt, rows)
    }),
  )
  const summaries = settled.flatMap(result => (result.status === 'fulfilled' ? [result.value] : []))
  if (summaries.length > 0) return { ok: true, data: summaries }
  const firstFailure = settled.find(result => result.status === 'rejected')
  return { ok: false, error: adsErrorMessage(firstFailure?.reason) }
}

export async function getAdsAccountReport(key: string, range: AdsRange): Promise<AdsResult<AdsAccountReport>> {
  const account = findAdsAccount(key)
  if (!account) return { ok: false, error: 'Unknown account' }
  const queries = adsQueries(range)
  try {
    // First and alone: it decides whether the Performance Max query is needed, and a missing
    // connection fails here once instead of six times.
    const campaigns = await read(account, queries.campaigns)
    const none: CachedRead = { rows: [], fetchedAt: campaigns.fetchedAt }
    const [adGroups, keywords, searchTerms, ads, landingPages, pmaxSearchTerms, attributions] = await Promise.all([
      read(account, queries.adGroups),
      read(account, queries.keywords),
      read(account, queries.searchTerms),
      read(account, queries.ads),
      read(account, queries.landingPages),
      // Performance Max terms are an extra; the report stands without them.
      hasActivePmax(campaigns.rows) ? read(account, queries.pmaxSearchTerms).catch(() => none) : none,
      account.appHost ? bookingAttributions(range, account.timeZone) : null,
    ])
    const reads = [campaigns, adGroups, keywords, searchTerms, ads, landingPages, pmaxSearchTerms]
    const report = buildAccountReport(
      refOf(account),
      range,
      oldest(reads),
      {
        campaigns: campaigns.rows,
        adGroups: adGroups.rows,
        keywords: keywords.rows,
        searchTerms: searchTerms.rows,
        pmaxSearchTerms: pmaxSearchTerms.rows,
        ads: ads.rows,
        landingPages: landingPages.rows,
      },
      attributions,
      account.appHost,
    )
    return { ok: true, data: report }
  } catch (err) {
    if (!(err instanceof GoogleAdsError)) console.error('[ads-report] report failed:', err instanceof Error ? err.message : 'unknown error')
    return { ok: false, error: adsErrorMessage(err) }
  }
}

/** What changed in the account over the last 14 days, newest first, at most 100. Google can take a few minutes to list a change. */
export async function getAdsChanges(key: string): Promise<AdsResult<AdsChangeRow[]>> {
  const account = findAdsAccount(key)
  if (!account) return { ok: false, error: 'Unknown account' }
  try {
    const { rows } = await read(account, ADS_CHANGES_QUERY)
    return { ok: true, data: mapChanges(rows, account.timeZone) }
  } catch (err) {
    if (!(err instanceof GoogleAdsError)) console.error('[ads-report] changes failed:', err instanceof Error ? err.message : 'unknown error')
    return { ok: false, error: adsErrorMessage(err) }
  }
}

/**
 * Ad group names and "adgroup" tags for an account, from the same cached read the report uses.
 * For matching Analytics rows to ad groups. Null when Google Ads cannot be read.
 */
export async function getAdGroupLookup(key: string, range: AdsRange): Promise<{ names: Map<string, string>; tags: Map<string, string> } | null> {
  const account = findAdsAccount(key)
  if (!account) return null
  try {
    const { rows } = await read(account, adsQueries(range).adGroups)
    return { names: new Map(rows.map(row => [id(row.adGroup?.id), row.adGroup?.name ?? ''])), tags: adGroupTags(rows) }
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
