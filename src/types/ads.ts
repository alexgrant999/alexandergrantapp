// Contract for the Google Ads section of the dashboard. The service in
// src/lib/services/ads-report.ts returns these shapes and the pages under
// src/app/dashboard/ads render them. Money is in the account's own currency, as a number of
// whole units (12.5 means 12.50), never micros.

export const ADS_RANGES = ['today', 'yesterday', '7d', '30d', 'month', 'last-month', 'all'] as const
export type AdsRange = (typeof ADS_RANGES)[number]

// 'summary' replaced 'campaigns' on 2026-12-15: an account opens on its figures, graphs and campaigns. An old ?tab=campaigns link lands on it.
export const ADS_TABS = ['summary', 'search-terms', 'keywords', 'ads', 'pages', 'visitors', 'changes'] as const
export type AdsTab = (typeof ADS_TABS)[number]

export type AdsStatus = 'ENABLED' | 'PAUSED' | 'REMOVED'

export interface AdsAccountRef {
  /** URL segment, for example "alexgrant" or "playday". */
  key: string
  /** Ten digits, no dashes. */
  customerId: string
  name: string
  currency: string
}

export interface AdsMetrics {
  impressions: number
  clicks: number
  cost: number
  conversions: number
  /** What Google values those conversions at, in the account currency. Its own claim, not orders or bookings. */
  conversionValue: number
  /** Clicks over impressions as a fraction (0.05 is 5 percent); null with no impressions. */
  ctr: number | null
  /** Null with no clicks. */
  avgCpc: number | null
}

export interface AdsCampaignRow {
  id: string
  name: string
  status: AdsStatus
  /** Plain words: "Search", "Performance Max", "YouTube (Demand Gen)". */
  channel: string
  /** Plain words for why it is or is not serving, for example "Serving", "Paused", "Ended", "Limited by budget". */
  serving: string
  /** Plain words: "Maximize clicks", "Maximize conversions". */
  bidding: string
  cpcCap: number | null
  dailyBudget: number | null
  /** YYYY-MM-DD, null when it has no end date. */
  endDate: string | null
  /** True when the dashboard may change the daily budget: a daily budget this campaign does not share with another. */
  budgetEditable: boolean
  metrics: AdsMetrics
}

export interface AdsAdGroupRow {
  id: string
  campaignId: string
  campaignName: string
  name: string
  status: AdsStatus
  /** False for ad groups that cannot hold keywords (YouTube and other Demand Gen groups). */
  takesKeywords: boolean
  metrics: AdsMetrics
  /**
   * Calls booked on alexandergrant.app whose saved UTM tags name this ad group, in the same
   * range. Null for accounts whose results do not live in this app's database.
   */
  bookedCalls: number | null
}

export interface AdsKeywordRow {
  id: string
  adGroupId: string
  adGroupName: string
  campaignName: string
  text: string
  matchType: 'EXACT' | 'PHRASE' | 'BROAD'
  status: AdsStatus
  /** 1 to 10, null when Google has not rated it. */
  qualityScore: number | null
  metrics: AdsMetrics
}

export interface AdsSearchTermRow {
  /** What the person typed. */
  term: string
  adGroupId: string
  adGroupName: string
  campaignName: string
  /** The keyword that matched, null when Google does not report it (Performance Max). */
  matchedKeyword: string | null
  /** Whether the term is already a keyword, already a negative, or neither. */
  state: 'ADDED' | 'EXCLUDED' | 'NONE'
  metrics: AdsMetrics
}

export interface AdsAdRow {
  id: string
  adGroupId: string
  adGroupName: string
  campaignName: string
  status: AdsStatus
  /** Plain words: "Approved", "Under review", "Limited", "Disapproved". */
  approval: string
  /** Plain words: "Excellent", "Good", "Average", "Poor"; null when Google gives none. */
  strength: string | null
  /** pinned is the headline position 1 to 3, null when unpinned. */
  headlines: { text: string; pinned: number | null }[]
  descriptions: string[]
  finalUrl: string | null
  /** True only for ads whose landing page the dashboard can change (responsive search ads). */
  urlEditable: boolean
  metrics: AdsMetrics
}

export interface AdsLandingPageRow {
  /** Final URL without tracking parameters. */
  url: string
  /** Path of this app's page editor for the page ("/edit/<slug>"), null when the page is not one of ours. */
  editUrl: string | null
  /** Ads that send people to this page. finalUrl is the ad's own full address, tracking parameters included, null when Google gives none. */
  ads: { id: string; adGroupId: string; adGroupName: string; urlEditable: boolean; finalUrl: string | null }[]
  metrics: AdsMetrics
}

export interface AdsAccountSummary {
  account: AdsAccountRef
  range: AdsRange
  totals: AdsMetrics
  /** Campaigns currently enabled. */
  enabledCampaigns: number
  /** Sum of the daily budgets of enabled campaigns. */
  dailyBudget: number
  /** ISO time the figures were read from Google. */
  fetchedAt: string
}

export interface AdsAccountReport {
  account: AdsAccountRef
  range: AdsRange
  fetchedAt: string
  /**
   * The campaign or ad group this report is narrowed to, null for the whole account. When set, the
   * totals and every list below cover the selection only: one campaign, its ad groups (or the one ad
   * group), and the keywords, search terms, ads and landing pages under it. The search term limits
   * apply after the narrowing, and landing page figures count only the selection's clicks.
   */
  scope: AdsScopeInfo | null
  totals: AdsMetrics
  /** Rows that are enabled or had impressions in the range, most spend first. */
  campaigns: AdsCampaignRow[]
  adGroups: AdsAdGroupRow[]
  keywords: AdsKeywordRow[]
  /** At most 200 from Search campaigns plus at most 100 from Performance Max, most clicks first. */
  searchTerms: AdsSearchTermRow[]
  ads: AdsAdRow[]
  landingPages: AdsLandingPageRow[]
}

/** Every service call returns this; the pages never see a thrown error or a Google message. */
export type AdsResult<T> = { ok: true; data: T } | { ok: false; error: string }

// ---------------------------------------------------------------------------
// Added 2026-12-14: edits, the change history, and what visitors did.
// ---------------------------------------------------------------------------

export type AdsMatchType = 'EXACT' | 'PHRASE' | 'BROAD'

/**
 * Every change the dashboard can make in Google Ads. Nothing else is possible: no bids, no new
 * campaigns or ad groups, and nothing is ever removed except a keyword.
 */
export type AdsEdit =
  | { kind: 'addKeyword'; adGroupId: string; text: string; matchType: AdsMatchType }
  /** Google cannot edit a keyword's text, so this removes the old one and adds the new one in one request. */
  | { kind: 'replaceKeyword'; adGroupId: string; keywordId: string; text: string; matchType: AdsMatchType }
  | { kind: 'setKeywordStatus'; adGroupId: string; keywordId: string; status: 'ENABLED' | 'PAUSED' }
  | { kind: 'removeKeyword'; adGroupId: string; keywordId: string }
  | { kind: 'addNegative'; scope: 'adGroup' | 'campaign'; scopeId: string; text: string; matchType: AdsMatchType }
  /** Changes where one ad sends people. Google reviews the ad again afterwards. */
  | { kind: 'setAdFinalUrl'; adGroupId: string; adId: string; finalUrl: string }
  // Added 2026-12-15. These three change what an account may spend, so they carry the guards described on AdsEditPreview.
  | { kind: 'setCampaignStatus'; campaignId: string; status: 'ENABLED' | 'PAUSED' }
  | { kind: 'setAdGroupStatus'; adGroupId: string; status: 'ENABLED' | 'PAUSED' }
  /** A new average daily budget in the account currency, for a campaign whose budget is daily and not shared. */
  | { kind: 'setCampaignBudget'; campaignId: string; dailyBudget: number }

/** What an edit would do, checked with Google (validate only) but not applied. */
export interface AdsEditPreview {
  /** One plain sentence, for example: Add exact keyword "class booking software" to T2 studio booking. */
  summary: string
  before: string | null
  after: string | null
  /** Things worth knowing before confirming, for example "Google will review this ad again". */
  warnings: string[]
  /** One plain sentence on what the change does to spending, for example "This account could then spend up to $62.41 a day, $20.00 more than now." Null when spending is unaffected. */
  spendChange: string | null
  /**
   * The word the person must type to confirm, null when none is needed. Set on a client's account
   * when the change lets it spend more (switching a campaign or ad group on, raising a budget).
   */
  confirmWord: string | null
}

/**
 * What comes back with a confirmation, so the service can refuse a stale or unconfirmed one:
 * `before` is the preview's own `before`, and the change is refused with "check it again" when the
 * account no longer matches it. `word` is what the person typed when the preview asked for one.
 */
export interface AdsEditConfirmation {
  before: string | null
  word: string | null
}

export interface AdsEditReceipt extends AdsEditPreview {
  /** ISO time Google accepted the change. */
  appliedAt: string
  /** True when the change was read back from Google afterwards. False means Google accepted it but the read did not show it yet. */
  verified: boolean
}

export interface AdsChangeRow {
  /** ISO time. */
  at: string
  /** Email or "Google" for automatic changes. */
  who: string
  /** Plain words: "Keyword added", "Ad changed", "Campaign paused". */
  what: string
  /** Campaign, then ad group when there is one. */
  where: string
  /** Old and new values in plain words when Google reports them. */
  detail: string | null
}

/** What paid visitors did on the site, from Google Analytics, one row per keyword and landing page. */
export interface AdsVisitorRow {
  /** The matched keyword from the click's UTM tag, null when missing. */
  keyword: string | null
  /** The typed search where Google Analytics shares it, otherwise null. */
  searchTerm: string | null
  adGroupName: string | null
  landingPage: string
  sessions: number
  engagedSessions: number
  avgEngagementSeconds: number
  /** Null when Analytics does not report it. */
  pagesPerSession: number | null
  /** Sessions that reached the booking page. */
  reachedBooking: number
  /** Sessions that booked a call. */
  booked: number
  /** Link that opens the matching session recordings in Microsoft Clarity, null when not available. */
  recordingsUrl: string | null
}

export interface AdsVisitors {
  rows: AdsVisitorRow[]
  /** Where paid visitors went after the landing page, most sessions first. */
  nextPages: { path: string; sessions: number }[]
  clarity: {
    /** Link to all recordings of paid visits, null when the account has no Clarity project. */
    recordingsUrl: string | null
    /** Figures from Clarity's export when a token is set (scroll depth, dead clicks, rage clicks), otherwise null. */
    insights: { label: string; value: string }[] | null
  }
  /** Plain sentences about gaps, for example "Search terms appear a day after the Analytics link was made". */
  notes: string[]
  /**
   * What the rows cover. 'adGroup' or 'campaign' when they were narrowed to the selection that was
   * asked for, 'account' when they are every paid visit (no selection, or one Analytics cannot
   * separate, in which case a note says so).
   */
  covers: 'account' | 'campaign' | 'adGroup'
  fetchedAt: string
}

// ---------------------------------------------------------------------------
// Added 2026-12-14, second round: drilling into one campaign or ad group, and an overview that
// keeps an account's card when its read fails.
// ---------------------------------------------------------------------------

/**
 * The selection as the address asks for it: ?campaign=<id>&group=<id>, digits only. An ad group id
 * alone is enough, the service finds its campaign. Both null means the whole account.
 */
export interface AdsScope {
  campaignId: string | null
  adGroupId: string | null
}

/** The selection as the service resolved it against the account. Ids that are not in the account resolve to no selection. */
export interface AdsScopeInfo {
  campaignId: string
  campaignName: string
  /** Plain words, as AdsCampaignRow.channel: "Search", "Performance Max". */
  channel: string
  /** Null when the selection is a whole campaign. */
  adGroupId: string | null
  adGroupName: string | null
}

/** One card on the overview. A failed read keeps its card, with the service's own sentence. */
export type AdsOverviewCard = { ok: true; summary: AdsAccountSummary } | { ok: false; account: AdsAccountRef; error: string }

// ---------------------------------------------------------------------------
// Added 2026-12-15: one screen for every campaign in every account, with a verdict on each,
// graphs by day, and campaign, ad group and budget changes.
// ---------------------------------------------------------------------------

/** What an account counts as a result. 'calls' are calls booked on this site that came from an ad. 'purchases' are the purchases Google reports for the account's own purchase action. */
export type AdsOutcomeKind = 'calls' | 'purchases'

export interface AdsOutcome {
  kind: AdsOutcomeKind
  /** Null when the figure could not be read (for example the bookings table was unreachable). */
  count: number | null
  /** What Google values the purchases at. Always null for calls. */
  value: number | null
}

export type AdsVerdict = 'not-working' | 'too-early' | 'working' | 'not-running'

/**
 * The verdict rules, per account. A verdict always covers the last 30 complete days, whatever
 * range the figures show, and the first rule that matches wins:
 *  1. not-running: Google says the campaign is paused, removed, ended, not started or unable to serve. Limited by budget still counts as running.
 *  2. too-early: shown on fewer than minDaysShown days, or the outcome could not be read.
 *  3. working: at least minOutcomes outcomes, and (calls) spend per call at or under maxCostPerCall, or (purchases) value at least minValuePerDollar times spend.
 *  4. not-working: (calls) spent at least spendWithNothing with no calls, or at least minOutcomes calls costing more than maxCostPerCall each.
 *     (purchases) spent at least spendWithNothing over at least clicksWithNothing clicks with no purchases, or at least minOutcomes purchases worth less than minValuePerDollar times spend.
 *  5. too-early: everything else.
 */
export interface AdsVerdictRules {
  minDaysShown: number
  minOutcomes: number
  spendWithNothing: number
  /** Purchases only. */
  clicksWithNothing: number | null
  /** Calls only. */
  maxCostPerCall: number | null
  /** Purchases only. */
  minValuePerDollar: number | null
}

/** One campaign on the all-campaigns screen. */
export interface AdsBoardCampaign {
  account: AdsAccountRef
  /** Figures for the range the screen shows. Every campaign that is not removed is listed, including paused ones nobody saw. */
  campaign: AdsCampaignRow
  /** Outcomes for the range the screen shows. */
  outcome: AdsOutcome
  /** Its ad groups, figures for the same range. Empty for Performance Max. */
  adGroups: AdsAdGroupRow[]
  verdict: AdsVerdict
  /** One line of evidence in plain words: "Paused", "Shown on 3 days so far", "0 calls from $512.40", "4 purchases worth 3.1 times the spend". */
  reason: string
}

/** One day of one account or campaign. Days with nothing are present with zeros. */
export interface AdsDailyPoint {
  /** YYYY-MM-DD in the account's time zone. */
  date: string
  cost: number
  clicks: number
  impressions: number
  /** Booked calls or purchases that day, null when they could not be read. */
  outcomes: number | null
  /** True for today, which is not over yet. */
  partial: boolean
}

export interface AdsSeries {
  outcomeKind: AdsOutcomeKind
  /** Oldest first. The days of the range shown, capped at the last 90. For 'today', 'yesterday' and 'all' it is the last 30 complete days plus today, and `title` says so. */
  days: AdsDailyPoint[]
  /** For example "Last 7 days" or "Last 30 days (the range above is too short to chart)". */
  title: string
}

/** One account on the all-campaigns screen. A failed read keeps its place, named, with the service's sentence. */
export type AdsBoardAccount =
  | { ok: true; account: AdsAccountRef; totals: AdsMetrics; outcome: AdsOutcome; rules: AdsVerdictRules; series: AdsSeries }
  | { ok: false; account: AdsAccountRef; error: string }

export interface AdsBoard {
  range: AdsRange
  fetchedAt: string
  accounts: AdsBoardAccount[]
  /** Every campaign of every account that could be read. The screen sorts and filters them. */
  campaigns: AdsBoardCampaign[]
}
