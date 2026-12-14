import crypto from 'node:crypto'
import { unstable_cache } from 'next/cache'
import { ADS_CACHE_TAG, adGroupIdFromUtmContent, asksForScope, findAdsAccount, getAdGroupLookup } from '@/lib/services/ads-report'
import { localParts, shiftDate } from '@/lib/time'
import type { AdsRange, AdsResult, AdsScope, AdsScopeInfo, AdsVisitorRow, AdsVisitors } from '@/types/ads'

/**
 * What people who clicked an ad did on the site: Google Analytics for the figures, Microsoft
 * Clarity for the recordings. Read only and server only.
 *
 * Analytics is read as a service account. GA4_SERVICE_ACCOUNT_JSON (the key file's contents) is
 * used when set; otherwise the calendar's GOOGLE_SERVICE_ACCOUNT_EMAIL and
 * GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY are. Either way the account needs the Viewer role on the
 * property. Clarity figures need CLARITY_API_TOKEN and are optional.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GA4_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'
const GA4_API = 'https://analyticsdata.googleapis.com/v1beta'
const CLARITY_EXPORT_URL = 'https://www.clarity.ms/export-data/api/v1/project-live-insights'
const REQUEST_TIMEOUT_MS = 20_000
const GA4_CACHE_SECONDS = 30 * 60
// Clarity allows 10 export requests per project per day. Four windows a day leaves room for retries.
const CLARITY_CACHE_SECONDS = 6 * 60 * 60
const CLARITY_DAYS = 3
/** The event the site sends from /book/thanks once per booking (src/components/booking/BookCallConversion.tsx). */
export const BOOKING_EVENT = 'book_call'
export const BOOKING_PATH = '/book'
const ROW_LIMIT = 250

type VisitorFailure = 'not_connected' | 'denied' | 'quota' | 'failed'

class VisitorError extends Error {
  constructor(readonly kind: VisitorFailure) {
    super(`visitors: ${kind}`)
    this.name = 'VisitorError'
  }
}

const ERROR_SENTENCES: Record<VisitorFailure, string> = {
  not_connected: 'Google Analytics is not connected',
  denied: 'Google Analytics would not let this app read the site. Its service account needs the Viewer role on the property',
  quota: 'Google Analytics has had its limit of requests for now, try again later',
  failed: 'Google Analytics could not be read just now, try again in a few minutes',
}

interface ServiceAccount {
  clientEmail: string
  privateKey: string
}

/** The service account to read Analytics as, from the env at call time. Null when none is set or the JSON cannot be read. */
export function ga4ServiceAccount(): ServiceAccount | null {
  const json = process.env.GA4_SERVICE_ACCOUNT_JSON?.trim()
  if (json) {
    try {
      const parsed: unknown = JSON.parse(json)
      const fields = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
      if (typeof fields.client_email === 'string' && typeof fields.private_key === 'string') return { clientEmail: fields.client_email, privateKey: fields.private_key }
    } catch {
      // Falls through to the log line below; the value itself is never printed.
    }
    console.error('[ads-visitors] GA4_SERVICE_ACCOUNT_JSON is set but is not a service account key file')
    return null
  }
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim()
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n').trim()
  return clientEmail && privateKey ? { clientEmail, privateKey } : null
}

let cachedToken: { value: string; clientEmail: string; expiresAt: number } | null = null

/** An RS256 JWT bearer grant, the same exchange src/lib/services/google-calendar.ts makes, for the Analytics read scope. */
async function ga4AccessToken(account: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.clientEmail === account.clientEmail && Date.now() < cachedToken.expiresAt) return cachedToken.value
  const iat = Math.floor(Date.now() / 1000)
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url')
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: account.clientEmail, scope: GA4_SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 })}`
  let assertion: string
  try {
    assertion = `${unsigned}.${crypto.sign('RSA-SHA256', Buffer.from(unsigned), account.privateKey).toString('base64url')}`
  } catch {
    console.error('[ads-visitors] the service account private key could not be used to sign')
    throw new VisitorError('not_connected')
  }
  let res: Response
  try {
    res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    console.error('[ads-visitors] token exchange did not complete:', err instanceof Error ? err.name : 'unknown error')
    throw new VisitorError('failed')
  }
  const body: unknown = await res.json().catch(() => null)
  const fields = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  if (!res.ok || typeof fields.access_token !== 'string') {
    console.error('[ads-visitors] token exchange refused:', res.status, String(fields.error ?? ''), String(fields.error_description ?? ''))
    throw new VisitorError(res.status >= 500 ? 'failed' : 'not_connected')
  }
  const lifetimeMs = (typeof fields.expires_in === 'number' ? fields.expires_in : 3600) * 1000
  cachedToken = { value: fields.access_token, clientEmail: account.clientEmail, expiresAt: Date.now() + lifetimeMs - 120_000 }
  return fields.access_token
}

/** `today` is the account's local date (YYYY-MM-DD), used only for the calendar month ranges. */
export function ga4Dates(range: AdsRange, today: string): { startDate: string; endDate: string } {
  const monthStart = `${today.slice(0, 7)}-01`
  const lastMonthEnd = shiftDate(monthStart, -1)
  const dates: Record<AdsRange, { startDate: string; endDate: string }> = {
    today: { startDate: 'today', endDate: 'today' },
    yesterday: { startDate: 'yesterday', endDate: 'yesterday' },
    // Ending yesterday, to cover the same days as Google Ads' LAST_7_DAYS and LAST_30_DAYS.
    '7d': { startDate: '7daysAgo', endDate: 'yesterday' },
    '30d': { startDate: '30daysAgo', endDate: 'yesterday' },
    month: { startDate: monthStart, endDate: 'today' },
    'last-month': { startDate: `${lastMonthEnd.slice(0, 7)}-01`, endDate: lastMonthEnd },
    // The earliest date the Analytics Data API accepts.
    all: { startDate: '2015-08-14', endDate: 'today' },
  }
  return dates[range]
}

type Ga4Filter = { filter: { fieldName: string; stringFilter?: { matchType: 'EXACT'; value: string }; inListFilter?: { values: string[] } } }

const exact = (fieldName: string, value: string): Ga4Filter => ({ filter: { fieldName, stringFilter: { matchType: 'EXACT', value } } })

const ROW_DIMENSIONS = ['sessionManualTerm', 'sessionManualAdContent', 'landingPage']

/**
 * The five reports, sent as one batch (five is the most a batch takes): the rows themselves, the
 * same rows counted only where the session saw the booking page, the same again where it sent the
 * booking event, where sessions went by landing page, and the typed searches. All of them are
 * sessions that came from google / cpc on `host`.
 *
 * The typed search is its own report because adding sessionGoogleAdsQuery to a report drops every
 * session Analytics has no Ads data for, which before the two were linked is all of them.
 */
export function ga4Requests(range: AdsRange, host: string, today: string = localParts('America/New_York').date) {
  const paid: Ga4Filter[] = [exact('sessionSource', 'google'), exact('sessionMedium', 'cpc'), { filter: { fieldName: 'hostName', inListFilter: { values: [host, `www.${host}`] } } }]
  const base = { dateRanges: [ga4Dates(range, today)], limit: String(ROW_LIMIT) }
  const dimensions = ROW_DIMENSIONS.map(name => ({ name }))
  const sessionsDesc = [{ metric: { metricName: 'sessions' }, desc: true }]
  return [
    {
      ...base,
      dimensions,
      metrics: [{ name: 'sessions' }, { name: 'engagedSessions' }, { name: 'userEngagementDuration' }, { name: 'screenPageViewsPerSession' }],
      dimensionFilter: { andGroup: { expressions: paid } },
      orderBys: sessionsDesc,
    },
    { ...base, dimensions, metrics: [{ name: 'sessions' }], dimensionFilter: { andGroup: { expressions: [...paid, exact('pagePath', BOOKING_PATH)] } } },
    { ...base, dimensions, metrics: [{ name: 'sessions' }], dimensionFilter: { andGroup: { expressions: [...paid, exact('eventName', BOOKING_EVENT)] } } },
    {
      ...base,
      // The ad group tag rides along so these pages can be narrowed to a selection like the rows are.
      dimensions: [{ name: 'landingPage' }, { name: 'pagePath' }, { name: 'sessionManualAdContent' }],
      metrics: [{ name: 'sessions' }],
      dimensionFilter: { andGroup: { expressions: [...paid, exact('eventName', 'page_view')] } },
      orderBys: sessionsDesc,
    },
    { ...base, dimensions: [{ name: 'sessionGoogleAdsQuery' }, ...dimensions], metrics: [{ name: 'sessions' }], dimensionFilter: { andGroup: { expressions: paid } }, orderBys: sessionsDesc },
  ]
}

export interface Ga4Report {
  rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[]
}

/** One batchRunReports call. Throws VisitorError; the detail is logged here. */
export async function fetchGa4Reports(propertyId: string, requests: unknown[], token: string): Promise<Ga4Report[]> {
  if (!/^\d{1,15}$/.test(propertyId)) throw new VisitorError('failed')
  let res: Response
  try {
    res = await fetch(`${GA4_API}/properties/${propertyId}:batchRunReports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    console.error('[ads-visitors] Analytics request did not complete:', err instanceof Error ? err.name : 'unknown error')
    throw new VisitorError('failed')
  }
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const error = body && typeof body === 'object' ? (body as { error?: { status?: unknown; message?: unknown } }).error : undefined
    console.error(`[ads-visitors] Analytics HTTP ${res.status} ${String(error?.status ?? '')}: ${String(error?.message ?? '').slice(0, 400)}`)
    throw new VisitorError(res.status === 403 || res.status === 401 ? 'denied' : res.status === 429 ? 'quota' : 'failed')
  }
  const reports: unknown = body && typeof body === 'object' ? (body as { reports?: unknown }).reports : undefined
  return Array.isArray(reports) ? (reports as Ga4Report[]) : []
}

/** Analytics writes a missing value as "(not set)", "(not provided)" or an empty string. */
export function ga4Value(value: string | undefined): string | null {
  const text = (value ?? '').trim()
  return text === '' || /^\((not set|not provided|other)\)$/i.test(text) ? null : text
}

function num(value: string | undefined): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

export interface AdGroupLookup {
  names: ReadonlyMap<string, string>
  tags: ReadonlyMap<string, string>
}

/** The ad group a utm_content value names: its real name when Google Ads knows it, otherwise the tag as sent. */
export function adGroupNameFor(adContent: string | null, lookup: AdGroupLookup | null): string | null {
  if (!adContent) return null
  const adGroupId = adGroupIdFromUtmContent(adContent, lookup?.tags)
  return (adGroupId && lookup?.names.get(adGroupId)) || adContent.split('/')[0] || null
}

function sessionsByRow(report: Ga4Report | undefined): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of report?.rows ?? []) {
    const key = (row.dimensionValues ?? []).map(d => d.value ?? '').join('\n')
    counts.set(key, (counts.get(key) ?? 0) + num(row.metricValues?.[0]?.value))
  }
  return counts
}

/** The typed searches behind each row, most sessions first, at most three, as one string. */
function searchTermsByRow(report: Ga4Report | undefined): Map<string, string> {
  const byRow = new Map<string, { term: string; sessions: number }[]>()
  for (const row of report?.rows ?? []) {
    const [query, ...dims] = (row.dimensionValues ?? []).map(d => d.value ?? '')
    const term = ga4Value(query)
    if (!term) continue
    const key = dims.join('\n')
    byRow.set(key, [...(byRow.get(key) ?? []), { term, sessions: num(row.metricValues?.[0]?.value) }])
  }
  return new Map(
    [...byRow].map(([key, terms]) => [
      key,
      terms
        .sort((a, b) => b.sessions - a.sessions)
        .slice(0, 3)
        .map(t => t.term)
        .join(', '),
    ]),
  )
}

/** Whether a utm_content value names one of the given ad groups. */
function namesOneOf(adContent: string | undefined, lookup: AdGroupLookup | null, adGroupIds: ReadonlySet<string>): boolean {
  const adGroupId = adGroupIdFromUtmContent(ga4Value(adContent), lookup?.tags)
  return adGroupId !== null && adGroupIds.has(adGroupId)
}

/** The contract's rows, most sessions first. With `adGroupIds`, only the rows whose tag names one of those ad groups. */
export function mapVisitorRows(reports: Ga4Report[], lookup: AdGroupLookup | null, adGroupIds: ReadonlySet<string> | null = null): AdsVisitorRow[] {
  const reachedBooking = sessionsByRow(reports[1])
  const booked = sessionsByRow(reports[2])
  const searchTerms = searchTermsByRow(reports[4])
  return (reports[0]?.rows ?? [])
    .filter(row => adGroupIds === null || namesOneOf(row.dimensionValues?.[1]?.value, lookup, adGroupIds))
    .map(row => {
      const dims = (row.dimensionValues ?? []).map(d => d.value ?? '')
      const key = dims.join('\n')
      const sessions = num(row.metricValues?.[0]?.value)
      const pages = row.metricValues?.[3]?.value
      return {
        keyword: ga4Value(dims[0]),
        searchTerm: searchTerms.get(key) ?? null,
        adGroupName: adGroupNameFor(ga4Value(dims[1]), lookup),
        landingPage: ga4Value(dims[2]) ?? '(unknown)',
        sessions,
        engagedSessions: num(row.metricValues?.[1]?.value),
        avgEngagementSeconds: sessions > 0 ? Math.round(num(row.metricValues?.[2]?.value) / sessions) : 0,
        pagesPerSession: pages === undefined || pages === '' ? null : Math.round(num(pages) * 100) / 100,
        reachedBooking: reachedBooking.get(key) ?? 0,
        booked: booked.get(key) ?? 0,
        // Clarity has no documented link that opens recordings already filtered, so there is none per row.
        recordingsUrl: null,
      }
    })
    .filter(row => row.sessions > 0)
    .sort((a, b) => b.sessions - a.sessions)
}

/** Pages seen in paid sessions other than the one the session landed on, most sessions first. Narrowed the same way as the rows. */
export function mapNextPages(report: Ga4Report | undefined, lookup: AdGroupLookup | null = null, adGroupIds: ReadonlySet<string> | null = null): { path: string; sessions: number }[] {
  const byPath = new Map<string, number>()
  for (const row of report?.rows ?? []) {
    if (adGroupIds !== null && !namesOneOf(row.dimensionValues?.[2]?.value, lookup, adGroupIds)) continue
    const landing = row.dimensionValues?.[0]?.value ?? ''
    const path = ga4Value(row.dimensionValues?.[1]?.value)
    // The landing page arrives with its query string, the page path without.
    if (!path || path === landing.split('?')[0]) continue
    byPath.set(path, (byPath.get(path) ?? 0) + num(row.metricValues?.[0]?.value))
  }
  return [...byPath]
    .map(([path, sessions]) => ({ path, sessions }))
    .filter(page => page.sessions > 0)
    .sort((a, b) => b.sessions - a.sessions || a.path.localeCompare(b.path))
    .slice(0, 25)
}

/** The project's recordings page. Clarity documents no way to open it already filtered. */
export function clarityRecordingsUrl(projectId: string | null): string | null {
  return projectId && /^[a-z0-9]{6,20}$/i.test(projectId) ? `https://clarity.microsoft.com/projects/view/${projectId}/impressions` : null
}

type ClarityInfo = Record<string, unknown>

const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '')

/**
 * Figures for google / cpc visits from a Data Export API answer broken down by Source and Medium.
 * Microsoft documents the envelope (metricName, information) and the Traffic fields; the field
 * names of the other metrics are not documented, so each is read only if present.
 */
export function mapClarityInsights(body: unknown): { label: string; value: string }[] {
  if (!Array.isArray(body)) return []
  const paidRow = (metricName: string): ClarityInfo | undefined => {
    const block = body.find(item => item && typeof item === 'object' && (item as { metricName?: unknown }).metricName === metricName) as { information?: unknown } | undefined
    const rows = Array.isArray(block?.information) ? (block.information as ClarityInfo[]) : []
    return rows.find(row => row && typeof row === 'object' && text(row.Source).toLowerCase() === 'google' && text(row.Medium).toLowerCase() === 'cpc')
  }
  const insights: { label: string; value: string }[] = []
  const add = (label: string, raw: unknown, format: (n: number) => string) => {
    const n = Number(text(raw))
    if (text(raw) !== '' && Number.isFinite(n)) insights.push({ label, value: format(n) })
  }
  const whole = (n: number) => String(Math.round(n))
  const percent = (n: number) => `${Math.round(n * 10) / 10}%`

  const traffic = paidRow('Traffic')
  add('Sessions recorded', traffic?.totalSessionCount, whole)
  add('Pages per session', traffic?.PagesPerSessionPercentage, n => String(Math.round(n * 100) / 100))
  add('Average scroll depth', paidRow('ScrollDepth')?.averageScrollDepth, percent)
  add('Sessions with dead clicks', paidRow('DeadClickCount')?.sessionsWithMetricPercentage, percent)
  add('Sessions with rage clicks', paidRow('RageClickCount')?.sessionsWithMetricPercentage, percent)
  add('Sessions with quick backs', paidRow('QuickbackClick')?.sessionsWithMetricPercentage, percent)
  add('Sessions with excessive scrolling', paidRow('ExcessiveScroll')?.sessionsWithMetricPercentage, percent)
  return insights
}

async function fetchClarityInsights(token: string): Promise<{ label: string; value: string }[]> {
  const res = await fetch(`${CLARITY_EXPORT_URL}?numOfDays=${CLARITY_DAYS}&dimension1=Source&dimension2=Medium`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Clarity export HTTP ${res.status}`)
  return mapClarityInsights(await res.json())
}

// Not under the 'google-ads' tag: the Refresh button must not spend Clarity's ten requests a day.
const cachedClarityInsights = unstable_cache(async (_projectId: string, _window: number) => fetchClarityInsights(process.env.CLARITY_API_TOKEN ?? ''), ['clarity-insights'], {
  tags: ['clarity-insights'],
  revalidate: CLARITY_CACHE_SECONDS,
})

/** Null when there is no token or Clarity could not be read. The token belongs to one project, so only that project is asked. */
async function clarityInsights(projectId: string | null): Promise<{ label: string; value: string }[] | null> {
  if (!projectId || !process.env.CLARITY_API_TOKEN) return null
  try {
    return await cachedClarityInsights(projectId, Math.floor(Date.now() / (CLARITY_CACHE_SECONDS * 1000)))
  } catch (err) {
    console.error('[ads-visitors] Clarity insights could not be read:', err instanceof Error ? err.message : 'unknown error')
    return null
  }
}

interface CachedReports {
  reports: Ga4Report[]
  fetchedAt: string
}

const cachedGa4 = unstable_cache(
  async (propertyId: string, host: string, range: AdsRange, _halfHour: number): Promise<CachedReports> => {
    const account = ga4ServiceAccount()
    if (!account) throw new VisitorError('not_connected')
    const reports = await fetchGa4Reports(propertyId, ga4Requests(range, host), await ga4AccessToken(account))
    return { reports, fetchedAt: new Date().toISOString() }
  },
  ['ga4-ads-visitors-2'],
  { tags: [ADS_CACHE_TAG], revalidate: GA4_CACHE_SECONDS },
)

/** A selection resolved against the account, with the ad groups in it. */
export interface VisitorSelection {
  scope: AdsScopeInfo
  adGroupIds: readonly string[]
}

/**
 * `selection` is null for the whole account, and 'unreadable' when one was asked for but Google Ads
 * could not be read to resolve it. Analytics knows a visit's ad group only by the tag in its
 * utm_content, so the rows are narrowed when at least one visit in the range names an ad group.
 * Otherwise they stay account-wide and a note says so.
 */
export function buildVisitors(
  reports: Ga4Report[],
  fetchedAt: string,
  lookup: AdGroupLookup | null,
  clarity: { projectId: string | null; insights: { label: string; value: string }[] | null },
  selection: VisitorSelection | 'unreadable' | null = null,
): AdsVisitors {
  const all = reports[0]?.rows ?? []
  const placed = (row: NonNullable<Ga4Report['rows']>[number]) => adGroupIdFromUtmContent(ga4Value(row.dimensionValues?.[1]?.value), lookup?.tags) !== null
  const separable = selection !== null && selection !== 'unreadable' && selection.adGroupIds.length > 0 && all.some(placed)
  const adGroupIds = separable ? new Set(selection.adGroupIds) : null
  const covers = !separable ? 'account' : selection.scope.adGroupId !== null ? 'adGroup' : 'campaign'
  const thing = covers === 'adGroup' ? 'ad group' : 'campaign'

  const rows = mapVisitorRows(reports, lookup, adGroupIds)
  const recordingsUrl = clarityRecordingsUrl(clarity.projectId)
  const notes: string[] = []
  if (selection === 'unreadable') notes.push('Google Ads could not be read to find the selection, so these are all paid visits')
  else if (selection !== null && !separable) {
    const what = selection.scope.adGroupId !== null ? 'ad group' : 'campaign'
    notes.push(`Google Analytics cannot tell this ${what}'s visits from the rest, because none of the visits in this range carry an ad group tag. These are all paid visits`)
  }
  if (separable) {
    const untagged = all.filter(row => !placed(row)).reduce((sum, row) => sum + num(row.metricValues?.[0]?.value), 0)
    if (rows.length === 0) notes.push(`Google Analytics has no visits tagged with this ${thing} in this range`)
    if (untagged > 0) notes.push(`${untagged} paid ${untagged === 1 ? 'visit' : 'visits'} in this range carried no ad group tag, so ${untagged === 1 ? 'it' : 'they'} could not be placed and ${untagged === 1 ? 'is' : 'are'} left out`)
    if (all.length >= ROW_LIMIT) notes.push(`Only the ${ROW_LIMIT} busiest rows were read from Google Analytics, so a quiet ${thing} can be missing visits`)
  } else if (rows.length === 0) notes.push('Google Analytics has no visits from Google ads in this range')
  if (rows.length > 0 && rows.every(row => row.searchTerm === null)) {
    notes.push('The typed search is blank because Google Analytics was linked to Google Ads on 13 December 2026. It fills in for visits after that, where Google shares it')
  }
  notes.push('Google Analytics counts days on its own clock (Los Angeles time), so a day here can differ a little from the same day in Google Ads')
  if (clarity.insights) notes.push(clarity.insights.length > 0 ? `The Clarity figures cover ${separable ? 'all ' : ''}paid visits over the last ${CLARITY_DAYS} days, whatever ${separable ? 'is selected and whatever ' : ''}range is chosen above` : `Clarity has no paid visits on record for the last ${CLARITY_DAYS} days`)
  return { rows, nextPages: mapNextPages(reports[3], lookup, adGroupIds), clarity: { recordingsUrl, insights: clarity.insights }, notes, covers, fetchedAt }
}

/**
 * What paid visitors did, for the account or narrowed to a campaign or ad group. `covers` says which
 * the rows are: a selection Analytics cannot separate comes back account-wide, with a note.
 */
export async function getAdsVisitors(key: string, range: AdsRange, scope?: AdsScope): Promise<AdsResult<AdsVisitors>> {
  const account = findAdsAccount(key)
  if (!account) return { ok: false, error: 'Unknown account' }
  if (!account.ga4PropertyId || !account.appHost) return { ok: false, error: 'Google Analytics is not connected for this account, so there is nothing to show about its visitors' }
  if (!ga4ServiceAccount()) return { ok: false, error: ERROR_SENTENCES.not_connected }
  try {
    const [{ reports, fetchedAt }, lookup, insights] = await Promise.all([
      cachedGa4(account.ga4PropertyId, account.appHost, range, Math.floor(Date.now() / (GA4_CACHE_SECONDS * 1000))),
      getAdGroupLookup(key, range, scope),
      clarityInsights(account.clarityProjectId),
    ])
    const selection = lookup === null ? (asksForScope(scope) ? 'unreadable' : null) : lookup.scope ? { scope: lookup.scope, adGroupIds: lookup.adGroupIds } : null
    return { ok: true, data: buildVisitors(reports, fetchedAt, lookup, { projectId: account.clarityProjectId, insights }, selection) }
  } catch (err) {
    if (!(err instanceof VisitorError)) console.error('[ads-visitors] failed:', err instanceof Error ? err.message : 'unknown error')
    return { ok: false, error: ERROR_SENTENCES[err instanceof VisitorError ? err.kind : 'failed'] }
  }
}
