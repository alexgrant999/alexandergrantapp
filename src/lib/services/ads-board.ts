import { prisma } from '@/lib/db/prisma'
import { localParts, shiftDate, zonedTimeToUtc } from '@/lib/time'
import { GoogleAdsError, googleAdsConnected, type GoogleAdsRow } from '@/lib/services/google-ads'
import {
  adGroupIdFromUtmContent,
  adGroupTags,
  adsErrorMessage,
  adsQueries,
  allAdsAccounts,
  asksForScope,
  bySpend,
  cachedAdsRead,
  findAdsAccount,
  gaqlDateFilter,
  mapAdGroup,
  mapCampaign,
  microsToUnits,
  rangeDays,
  refOf,
  resolveAdsScope,
  servingLabel,
  sumMetrics,
  toMetrics,
  type AdsAccount,
  type AdsRead,
  type AdsReader,
} from '@/lib/services/ads-report'
import type { AdsBoard, AdsBoardAccount, AdsBoardCampaign, AdsDailyPoint, AdsOutcome, AdsOutcomeKind, AdsRange, AdsResult, AdsScope, AdsSeries, AdsVerdict, AdsVerdictRules } from '@/types/ads'

/**
 * The all-campaigns screen and the graphs. Everything here reads; nothing changes an account.
 *
 * Per account the screen costs the campaign and ad group reads the account report already makes
 * (the same cache entries), one read of campaign figures by day, and for an account that counts
 * purchases one read of its purchase action by day. Lifetime adds one more purchase read, because
 * the daily one only reaches back SERIES_DAYS.
 */

/** How far back the by-day read goes. It covers every range but lifetime, and the verdict window. */
export const SERIES_DAYS = 93
/** A verdict always covers this many complete days, ending yesterday. */
export const VERDICT_DAYS = 30

export function adsDailyQuery(today: string): string {
  return `SELECT campaign.id, segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros FROM campaign WHERE segments.date BETWEEN '${shiftDate(today, -SERIES_DAYS)}' AND '${today}'`
}

/**
 * Conversions of the account's purchase action alone, per campaign, and per day when `byDay`. Google
 * does not allow this segment next to cost or clicks, so it is a query of its own.
 */
export function adsPurchasesQuery(account: AdsAccount, dateFilter: string, byDay: boolean): string {
  if (!/^\d{10}$/.test(account.customerId) || !/^\d{1,20}$/.test(account.purchaseActionId ?? '')) throw new GoogleAdsError('failed')
  return (
    `SELECT campaign.id, ${byDay ? 'segments.date, ' : ''}segments.conversion_action, metrics.conversions, metrics.conversions_value FROM campaign ` +
    `WHERE ${dateFilter} AND segments.conversion_action = 'customers/${account.customerId}/conversionActions/${account.purchaseActionId}'`
  )
}

export interface AdsBooking {
  createdAt: Date
  attribution: unknown
}

/** First bookings made between two instants. Throws when the database cannot be read. */
export type AdsBookingsReader = (from: Date, to: Date) => Promise<AdsBooking[]>

// A moved call is a second row pointing at the first, so only first bookings count, whatever became of them.
const bookingsFromDatabase: AdsBookingsReader = (from, to) =>
  prisma.callBooking.findMany({ where: { createdAt: { gte: from, lt: to }, rescheduledFromId: null }, select: { createdAt: true, attribution: true } })

/** Some outcomes of one campaign: a booked call, or a day's purchases. `date` is null for a figure that is not split by day. */
export interface AdsOutcomeEvent {
  campaignId: string
  adGroupId: string | null
  date: string | null
  count: number
  value: number
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function idOf(value: string | number | undefined): string {
  return value === undefined ? '' : String(value)
}

/** Booked calls as events, each on the day it was booked in the account's time zone. A call whose tag names no ad group in the account is left out. */
export function callEvents(bookings: AdsBooking[], adGroupRows: GoogleAdsRow[], timeZone: string): AdsOutcomeEvent[] {
  const tags = adGroupTags(adGroupRows)
  const campaignOf = new Map(adGroupRows.map(row => [idOf(row.adGroup?.id), idOf(row.campaign?.id)]))
  return bookings.flatMap(booking => {
    const attribution = booking.attribution
    if (!attribution || typeof attribution !== 'object' || Array.isArray(attribution)) return []
    const adGroupId = adGroupIdFromUtmContent((attribution as Record<string, unknown>).utm_content, tags)
    const campaignId = adGroupId ? campaignOf.get(adGroupId) : undefined
    return adGroupId && campaignId ? [{ campaignId, adGroupId, date: localParts(timeZone, booking.createdAt).date, count: 1, value: 0 }] : []
  })
}

export function purchaseEvents(rows: GoogleAdsRow[]): AdsOutcomeEvent[] {
  return rows.map(row => ({ campaignId: idOf(row.campaign?.id), adGroupId: null, date: row.segments?.date ?? null, count: Number(row.metrics?.conversions ?? 0) || 0, value: Number(row.metrics?.conversionsValue ?? 0) || 0 }))
}

/** The total of some events, for one campaign or for all of them. Null events (the figure could not be read) give a null count. */
export function sumOutcome(kind: AdsOutcomeKind, events: AdsOutcomeEvent[] | null, campaignId: string | null = null): AdsOutcome {
  if (events === null) return { kind, count: null, value: null }
  const own = campaignId === null ? events : events.filter(event => event.campaignId === campaignId)
  return {
    kind,
    count: round2(own.reduce((sum, event) => sum + event.count, 0)),
    value: kind === 'purchases' ? round2(own.reduce((sum, event) => sum + event.value, 0)) : null,
  }
}

function between(events: AdsOutcomeEvent[], first: string, last: string): AdsOutcomeEvent[] {
  return events.filter(event => event.date !== null && event.date >= first && event.date <= last)
}

/**
 * The account's outcomes by day, back to the start of the by-day window (and for calls back to the
 * start of the range shown, when that is earlier). Null when they could not be read: the bookings
 * table or the purchase query failed. That never fails the screen.
 */
async function readDailyOutcomes(account: AdsAccount, range: AdsRange, today: string, readRows: AdsReader, readBookings: AdsBookingsReader, adGroups: Promise<AdsRead> | null): Promise<AdsOutcomeEvent[] | null> {
  const windowStart = shiftDate(today, -SERIES_DAYS)
  if (account.outcomeKind === 'purchases') {
    try {
      return purchaseEvents((await readRows(account, adsPurchasesQuery(account, `segments.date BETWEEN '${windowStart}' AND '${today}'`, true))).rows)
    } catch (err) {
      if (!(err instanceof GoogleAdsError)) console.error('[ads-board] purchases could not be read:', err instanceof Error ? err.message : 'unknown error')
      return null
    }
  }
  // Before the database is asked: when Google cannot be read there is nothing to match the calls to.
  const adGroupRows = adGroups ? (await adGroups).rows : []
  const rangeStart = rangeDays(range, today).first
  try {
    const bookings = await readBookings(zonedTimeToUtc(rangeStart < windowStart ? rangeStart : windowStart, '00:00', account.timeZone), zonedTimeToUtc(shiftDate(today, 1), '00:00', account.timeZone))
    return callEvents(bookings, adGroupRows, account.timeZone)
  } catch (err) {
    console.error('[ads-board] booked calls could not be counted:', err instanceof Error ? err.message : 'unknown error')
    return null
  }
}

/** The outcomes inside the range shown. Lifetime purchases are the one case the by-day read does not cover. */
async function rangeOutcomes(account: AdsAccount, range: AdsRange, today: string, daily: AdsOutcomeEvent[] | null, readRows: AdsReader): Promise<AdsOutcomeEvent[] | null> {
  if (daily === null) return null
  if (range === 'all' && account.outcomeKind === 'purchases') {
    try {
      return purchaseEvents((await readRows(account, adsPurchasesQuery(account, gaqlDateFilter('all'), false))).rows)
    } catch {
      return null
    }
  }
  const { first, last } = rangeDays(range, today)
  return between(daily, first, last)
}

/** Why Google is not showing a campaign, in the words of servingLabel. Null when it is running, which includes limited by budget. */
export function notRunningReason(campaign: GoogleAdsRow['campaign']): string | null {
  const stopped = campaign?.status === 'PAUSED' || campaign?.status === 'REMOVED' || ['PAUSED', 'REMOVED', 'ENDED', 'PENDING', 'NOT_ELIGIBLE', 'MISCONFIGURED'].includes(campaign?.primaryStatus ?? '')
  return stopped ? servingLabel(campaign?.status, campaign?.primaryStatus, campaign?.primaryStatusReasons) : null
}

/** What a verdict is decided on: one campaign over the last 30 complete days. */
export interface AdsVerdictEvidence {
  notRunning: string | null
  /** Days with at least one impression. */
  daysShown: number
  cost: number
  clicks: number
  outcome: AdsOutcome
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/** The verdict and its one line of evidence, by the rules written on AdsVerdictRules. The first rule that matches wins. */
export function adsVerdict(evidence: AdsVerdictEvidence, rules: AdsVerdictRules, currency: string): { verdict: AdsVerdict; reason: string } {
  const { notRunning, daysShown, cost, clicks, outcome } = evidence
  const money = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)
  const calls = outcome.kind === 'calls'
  const noun = calls ? 'call' : 'purchase'

  if (notRunning !== null) return { verdict: 'not-running', reason: notRunning }
  if (daysShown < rules.minDaysShown) return { verdict: 'too-early', reason: daysShown === 0 ? `Not shown in the last ${VERDICT_DAYS} days` : `Shown on ${plural(daysShown, 'day')} so far` }
  if (outcome.count === null) return { verdict: 'too-early', reason: calls ? 'Booked calls could not be read' : 'Purchases could not be read' }

  const count = outcome.count
  const value = outcome.value ?? 0
  // Rounded down, so a campaign just under the line never reads as on it.
  const worth = cost > 0 ? `worth ${(Math.floor((value / cost) * 10) / 10).toFixed(1)} times the spend` : `worth ${money(value)} from no spend`
  const evidenceLine = count === 0 ? `0 ${noun}s from ${money(cost)}` : calls ? `${plural(count, noun)} at ${money(cost / count)} each` : `${plural(count, noun)} ${worth}`
  const enough = count >= rules.minOutcomes
  const good = calls ? cost <= (rules.maxCostPerCall ?? 0) * count : value >= (rules.minValuePerDollar ?? 0) * cost

  if (enough && good) return { verdict: 'working', reason: evidenceLine }
  if (enough) return { verdict: 'not-working', reason: evidenceLine }
  if (count === 0 && cost >= rules.spendWithNothing && (calls || clicks >= (rules.clicksWithNothing ?? 0))) {
    return { verdict: 'not-working', reason: calls ? evidenceLine : `${evidenceLine} and ${plural(clicks, 'click')}` }
  }
  return { verdict: 'too-early', reason: `${evidenceLine} so far` }
}

const SERIES_TITLES: Record<AdsRange, string> = {
  today: 'Last 30 days (the range above is too short to chart)',
  yesterday: 'Last 30 days (the range above is too short to chart)',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  month: 'This month',
  'last-month': 'Last month',
  all: 'Last 30 days (lifetime is too long to chart by day)',
}

/**
 * One point per day of the range, for the whole account or one campaign. Call it only with rows from
 * a read that succeeded: a day Google sent no row for had no impressions, and is filled with zeros.
 */
export function buildSeries(kind: AdsOutcomeKind, range: AdsRange, today: string, dailyRows: GoogleAdsRow[], outcomes: AdsOutcomeEvent[] | null, campaignId: string | null = null): AdsSeries {
  const charted = range === '7d' || range === '30d' || range === 'month' || range === 'last-month'
  const { first, last } = charted ? rangeDays(range, today) : { first: shiftDate(today, -VERDICT_DAYS), last: today }
  const figures = new Map<string, { impressions: number; clicks: number; micros: number }>()
  for (const row of dailyRows) {
    const date = row.segments?.date
    if (!date || (campaignId !== null && idOf(row.campaign?.id) !== campaignId)) continue
    const day = figures.get(date) ?? { impressions: 0, clicks: 0, micros: 0 }
    day.impressions += Number(row.metrics?.impressions ?? 0) || 0
    day.clicks += Number(row.metrics?.clicks ?? 0) || 0
    day.micros += Number(row.metrics?.costMicros ?? 0) || 0
    figures.set(date, day)
  }
  const counts = new Map<string, number>()
  for (const event of outcomes ?? []) {
    if (event.date === null || (campaignId !== null && event.campaignId !== campaignId)) continue
    counts.set(event.date, (counts.get(event.date) ?? 0) + event.count)
  }
  const days: AdsDailyPoint[] = []
  for (let date = first; date <= last; date = shiftDate(date, 1)) {
    const day = figures.get(date)
    days.push({
      date,
      cost: microsToUnits(day?.micros),
      clicks: day?.clicks ?? 0,
      impressions: day?.impressions ?? 0,
      outcomes: outcomes === null ? null : round2(counts.get(date) ?? 0),
      partial: date === today,
    })
  }
  return { outcomeKind: kind, days, title: SERIES_TITLES[range] }
}

/** Each campaign's days shown, spend and clicks over the verdict window, from the by-day rows. */
function verdictFigures(dailyRows: GoogleAdsRow[], first: string, last: string): Map<string, { days: Set<string>; micros: number; clicks: number }> {
  const figures = new Map<string, { days: Set<string>; micros: number; clicks: number }>()
  for (const row of dailyRows) {
    const date = row.segments?.date
    if (!date || date < first || date > last) continue
    const campaignId = idOf(row.campaign?.id)
    const own = figures.get(campaignId) ?? { days: new Set<string>(), micros: 0, clicks: 0 }
    if ((Number(row.metrics?.impressions ?? 0) || 0) > 0) own.days.add(date)
    own.micros += Number(row.metrics?.costMicros ?? 0) || 0
    own.clicks += Number(row.metrics?.clicks ?? 0) || 0
    figures.set(campaignId, own)
  }
  return figures
}

/** One account's part of the screen. Throws what the reader throws; a missing outcome does not throw. */
export async function readBoardAccount(
  account: AdsAccount,
  range: AdsRange,
  readRows: AdsReader,
  readBookings: AdsBookingsReader,
  now: Date = new Date(),
): Promise<{ entry: Extract<AdsBoardAccount, { ok: true }>; campaigns: AdsBoardCampaign[]; fetchedAt: string }> {
  const today = localParts(account.timeZone, now).date
  const queries = adsQueries(range)
  // First and alone, so a missing connection fails once.
  const campaigns = await readRows(account, queries.campaigns)
  const adGroupsRead = readRows(account, queries.adGroups)
  const [adGroups, daily, dailyOutcomes] = await Promise.all([adGroupsRead, readRows(account, adsDailyQuery(today)), readDailyOutcomes(account, range, today, readRows, readBookings, adGroupsRead)])
  const shown = await rangeOutcomes(account, range, today, dailyOutcomes, readRows)

  const kind = account.outcomeKind
  const ref = refOf(account)
  const [windowFirst, windowLast] = [shiftDate(today, -VERDICT_DAYS), shiftDate(today, -1)]
  const figures = verdictFigures(daily.rows, windowFirst, windowLast)
  const windowOutcomes = dailyOutcomes && between(dailyOutcomes, windowFirst, windowLast)
  const callsByAdGroup = new Map<string, number>()
  for (const event of shown ?? []) if (event.adGroupId) callsByAdGroup.set(event.adGroupId, (callsByAdGroup.get(event.adGroupId) ?? 0) + event.count)

  const boardCampaigns = campaigns.rows
    .filter(row => row.campaign?.status !== 'REMOVED')
    .map((row): AdsBoardCampaign => {
      const campaignId = idOf(row.campaign?.id)
      const own = figures.get(campaignId)
      const evidence: AdsVerdictEvidence = {
        notRunning: notRunningReason(row.campaign),
        daysShown: own?.days.size ?? 0,
        cost: microsToUnits(own?.micros),
        clicks: own?.clicks ?? 0,
        outcome: sumOutcome(kind, windowOutcomes, campaignId),
      }
      return {
        account: ref,
        campaign: mapCampaign(row),
        outcome: sumOutcome(kind, shown, campaignId),
        adGroups: adGroups.rows
          .filter(group => idOf(group.campaign?.id) === campaignId)
          .map(group => mapAdGroup(group, kind === 'calls' && shown ? callsByAdGroup : null))
          .sort(bySpend),
        ...adsVerdict(evidence, account.verdictRules, account.currency),
      }
    })

  return {
    entry: {
      ok: true,
      account: ref,
      // Removed campaigns are not listed, but what they spent in the range was still spent.
      totals: sumMetrics(campaigns.rows.map(row => toMetrics(row.metrics))),
      outcome: sumOutcome(kind, shown),
      rules: account.verdictRules,
      series: buildSeries(kind, range, today, daily.rows, dailyOutcomes),
    },
    campaigns: boardCampaigns,
    fetchedAt: [campaigns, adGroups, daily].map(r => r.fetchedAt).sort()[0],
  }
}

/** Every account, in the list's order. One that cannot be read keeps its place, with the sentence a page may show. */
export async function readBoard(range: AdsRange, readRows: AdsReader, readBookings: AdsBookingsReader, now: Date = new Date()): Promise<AdsBoard> {
  const loaded = await Promise.all(
    allAdsAccounts().map(async account => {
      try {
        return await readBoardAccount(account, range, readRows, readBookings, now)
      } catch (err) {
        if (!(err instanceof GoogleAdsError)) console.error('[ads-board] account failed:', err instanceof Error ? err.message : 'unknown error')
        const entry: AdsBoardAccount = { ok: false, account: refOf(account), error: adsErrorMessage(err) }
        return { entry, campaigns: [], fetchedAt: null }
      }
    }),
  )
  return {
    range,
    fetchedAt: loaded.flatMap(account => account.fetchedAt ?? []).sort()[0] ?? now.toISOString(),
    accounts: loaded.map(account => account.entry),
    campaigns: loaded.flatMap(account => account.campaigns),
  }
}

/** Fails as a whole only when Google Ads is not set up at all. Otherwise every account has its entry, read or not. */
export async function getAdsBoard(range: AdsRange): Promise<AdsResult<AdsBoard>> {
  if (!googleAdsConnected()) return { ok: false, error: adsErrorMessage(new GoogleAdsError('not_connected')) }
  return { ok: true, data: await readBoard(range, cachedAdsRead, bookingsFromDatabase) }
}

/**
 * The by-day figures for an account or one of its campaigns. Null for an ad group, which has no
 * chart. A selection that is not in the account gives the whole account, as the report does.
 */
export async function readSeries(account: AdsAccount, range: AdsRange, scope: AdsScope | null | undefined, readRows: AdsReader, readBookings: AdsBookingsReader, now: Date = new Date()): Promise<AdsSeries | null> {
  const today = localParts(account.timeZone, now).date
  const queries = adsQueries(range)
  const asks = asksForScope(scope)
  const [campaigns, adGroups] = await Promise.all([asks ? readRows(account, queries.campaigns) : null, asks || account.outcomeKind === 'calls' ? readRows(account, queries.adGroups) : null])
  const info = campaigns && adGroups ? resolveAdsScope(scope, campaigns.rows, adGroups.rows) : null
  if (info?.adGroupId) return null
  const [daily, outcomes] = await Promise.all([readRows(account, adsDailyQuery(today)), readDailyOutcomes(account, range, today, readRows, readBookings, adGroups && Promise.resolve(adGroups))])
  return buildSeries(account.outcomeKind, range, today, daily.rows, outcomes, info?.campaignId ?? null)
}

export async function getAdsSeries(key: string, range: AdsRange, scope?: AdsScope): Promise<AdsResult<AdsSeries | null>> {
  const account = findAdsAccount(key)
  if (!account) return { ok: false, error: 'Unknown account' }
  try {
    return { ok: true, data: await readSeries(account, range, scope, cachedAdsRead, bookingsFromDatabase) }
  } catch (err) {
    if (!(err instanceof GoogleAdsError)) console.error('[ads-board] series failed:', err instanceof Error ? err.message : 'unknown error')
    return { ok: false, error: adsErrorMessage(err) }
  }
}
