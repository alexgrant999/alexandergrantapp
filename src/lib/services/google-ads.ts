/**
 * Google Ads over REST, server only. searchGoogleAds reads (one GAQL query for one customer id).
 * mutateGoogleAds is the only thing here that can change an account, and it accepts nothing but
 * the operation shapes in GoogleAdsOperation: keyword criteria, one ad's final URL, a campaign's or
 * ad group's status (on or paused) and a budget's amount. Its only caller is src/lib/services/ads-edit.ts.
 */

const API_VERSION = 'v25'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const REQUEST_TIMEOUT_MS = 25_000
/** A token is reused until this long before Google says it expires. */
const TOKEN_SLACK_MS = 120_000

export type GoogleAdsFailure = 'not_connected' | 'auth' | 'denied' | 'quota' | 'failed'

/** Carries only the kind of failure. The detail is logged where it happens and never travels with the error. */
export class GoogleAdsError extends Error {
  /** Google's own error codes ("criterionError.KEYWORD_HAS_INVALID_CHARS"), enum names only, never its sentences. */
  constructor(
    readonly kind: GoogleAdsFailure,
    readonly codes: string[] = [],
  ) {
    super(`Google Ads: ${kind}`)
    this.name = 'GoogleAdsError'
  }
}

/** Numbers Google sends as int64 arrive as strings in JSON. */
type Int64 = string | number

export interface GoogleAdsMetricsFields {
  impressions?: Int64
  clicks?: Int64
  costMicros?: Int64
  conversions?: number
  conversionsValue?: number
}

export interface GoogleAdsTextAsset {
  text?: string
  pinnedField?: string
}

/** One side of a change (before or after). Only the resource that changed is present. */
export interface GoogleAdsChangedResource {
  campaign?: { name?: string; status?: string; targetSpend?: { cpcBidCeilingMicros?: Int64 }; endDateTime?: string; startDateTime?: string }
  campaignBudget?: { amountMicros?: Int64 }
  adGroup?: { name?: string; status?: string }
  adGroupCriterion?: { status?: string; negative?: boolean; keyword?: { text?: string; matchType?: string }; finalUrls?: string[] }
  campaignCriterion?: { negative?: boolean; keyword?: { text?: string; matchType?: string } }
  adGroupAd?: { status?: string }
  ad?: { finalUrls?: string[]; responsiveSearchAd?: GoogleAdsAdCopy }
}

export interface GoogleAdsChangeEvent {
  changeDateTime?: string
  userEmail?: string
  clientType?: string
  changeResourceType?: string
  resourceChangeOperation?: string
  changedFields?: string
  oldResource?: GoogleAdsChangedResource
  newResource?: GoogleAdsChangedResource
}

export interface GoogleAdsAdCopy {
  headlines?: GoogleAdsTextAsset[]
  descriptions?: GoogleAdsTextAsset[]
}

/** The fields this app selects, as searchStream returns them (camelCase, enums as names). Everything is optional. */
export interface GoogleAdsRow {
  campaign?: {
    resourceName?: string
    id?: Int64
    name?: string
    status?: string
    advertisingChannelType?: string
    primaryStatus?: string
    primaryStatusReasons?: string[]
    biddingStrategyType?: string
    targetSpend?: { cpcBidCeilingMicros?: Int64 }
    endDateTime?: string
  }
  campaignCriterion?: { resourceName?: string; criterionId?: Int64; negative?: boolean; keyword?: { text?: string; matchType?: string } }
  campaignBudget?: { resourceName?: string; amountMicros?: Int64; period?: string; explicitlyShared?: boolean; referenceCount?: Int64 }
  adGroup?: { resourceName?: string; type?: string; id?: Int64; name?: string; status?: string; urlCustomParameters?: { key?: string; value?: string }[] }
  adGroupCriterion?: {
    resourceName?: string
    criterionId?: Int64
    status?: string
    negative?: boolean
    type?: string
    keyword?: { text?: string; matchType?: string }
    qualityInfo?: { qualityScore?: number }
  }
  adGroupAd?: {
    status?: string
    adStrength?: string
    policySummary?: { approvalStatus?: string; reviewStatus?: string }
    ad?: {
      id?: Int64
      type?: string
      finalUrls?: string[]
      responsiveSearchAd?: GoogleAdsAdCopy
      demandGenMultiAssetAd?: GoogleAdsAdCopy
      demandGenVideoResponsiveAd?: GoogleAdsAdCopy
    }
  }
  searchTermView?: { searchTerm?: string; status?: string }
  campaignSearchTermView?: { searchTerm?: string }
  landingPageView?: { unexpandedFinalUrl?: string }
  segments?: { date?: string; conversionAction?: string; keyword?: { info?: { text?: string; matchType?: string } } }
  changeEvent?: GoogleAdsChangeEvent
  metrics?: GoogleAdsMetricsFields
}

interface AdsEnv {
  clientId: string
  clientSecret: string
  refreshToken: string
  developerToken: string | undefined
}

function readEnv(): AdsEnv {
  const clientId = process.env.GOOGLE_ADS_CLIENT_ID
  const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET
  const refreshToken = process.env.GOOGLE_ADS_REFRESH_TOKEN
  if (!clientId || !clientSecret || !refreshToken) throw new GoogleAdsError('not_connected')
  return { clientId, clientSecret, refreshToken, developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN || undefined }
}

/** Whether the three OAuth values are set. Cheap, so callers can ask before they reach for a cache. */
export function googleAdsConnected(): boolean {
  return Boolean(process.env.GOOGLE_ADS_CLIENT_ID && process.env.GOOGLE_ADS_CLIENT_SECRET && process.env.GOOGLE_ADS_REFRESH_TOKEN)
}

let cachedToken: { value: string; refreshToken: string; expiresAt: number } | null = null
let pendingToken: Promise<string> | null = null

async function exchangeRefreshToken(env: AdsEnv): Promise<string> {
  let res: Response
  try {
    res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: env.clientId,
        client_secret: env.clientSecret,
        refresh_token: env.refreshToken,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    console.error('[google-ads] token exchange did not complete:', err instanceof Error ? err.name : 'unknown error')
    throw new GoogleAdsError('failed')
  }
  const body: unknown = await res.json().catch(() => null)
  const fields = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  if (!res.ok || typeof fields.access_token !== 'string') {
    // Google's error body here is { error, error_description }; neither holds a credential.
    console.error('[google-ads] token exchange refused:', res.status, String(fields.error ?? ''), String(fields.error_description ?? ''))
    throw new GoogleAdsError(res.status >= 500 ? 'failed' : 'auth')
  }
  const lifetimeMs = (typeof fields.expires_in === 'number' ? fields.expires_in : 3600) * 1000
  cachedToken = { value: fields.access_token, refreshToken: env.refreshToken, expiresAt: Date.now() + lifetimeMs - TOKEN_SLACK_MS }
  return fields.access_token
}

async function accessToken(env: AdsEnv): Promise<string> {
  if (cachedToken && cachedToken.refreshToken === env.refreshToken && Date.now() < cachedToken.expiresAt) return cachedToken.value
  // Parallel queries on a cold start share one exchange.
  pendingToken ??= exchangeRefreshToken(env).finally(() => {
    pendingToken = null
  })
  return pendingToken
}

interface ApiErrorDetail {
  status: string
  codes: string[]
  message: string
  requestId: string
}

/** The parts of Google's error body worth logging. Its messages name fields and customer ids, never credentials. */
export function readApiError(body: unknown): ApiErrorDetail {
  const first: unknown = Array.isArray(body) ? body[0] : body
  const error = first && typeof first === 'object' ? (first as { error?: unknown }).error : undefined
  const fields = error && typeof error === 'object' ? (error as Record<string, unknown>) : {}
  const codes: string[] = []
  const messages: string[] = []
  let requestId = ''
  for (const detail of Array.isArray(fields.details) ? fields.details : []) {
    if (!detail || typeof detail !== 'object') continue
    const d = detail as { errors?: unknown; requestId?: unknown }
    if (typeof d.requestId === 'string') requestId = d.requestId
    for (const item of Array.isArray(d.errors) ? d.errors : []) {
      if (!item || typeof item !== 'object') continue
      const e = item as { errorCode?: unknown; message?: unknown }
      if (e.errorCode && typeof e.errorCode === 'object') {
        for (const [family, code] of Object.entries(e.errorCode)) codes.push(`${family}.${String(code)}`)
      }
      if (typeof e.message === 'string') messages.push(e.message)
    }
  }
  const message = messages.length > 0 ? messages.join(' | ') : typeof fields.message === 'string' ? fields.message : ''
  return { status: typeof fields.status === 'string' ? fields.status : '', codes, message: message.slice(0, 600), requestId }
}

export function failureKind(httpStatus: number, detail: ApiErrorDetail): GoogleAdsFailure {
  if (httpStatus === 429 || detail.status === 'RESOURCE_EXHAUSTED' || detail.codes.some(code => code.startsWith('quotaError.'))) return 'quota'
  if (httpStatus === 401 || detail.status === 'UNAUTHENTICATED') return 'auth'
  if (httpStatus === 403 || detail.status === 'PERMISSION_DENIED') return 'denied'
  return 'failed'
}

/** searchStream answers with an array of batches, each holding some of the rows. */
export function rowsFromStream(body: unknown): GoogleAdsRow[] {
  if (!Array.isArray(body)) return []
  return body.flatMap(batch => {
    const results: unknown = batch && typeof batch === 'object' ? (batch as { results?: unknown }).results : undefined
    return Array.isArray(results) ? (results as GoogleAdsRow[]) : []
  })
}

export interface GoogleAdsTarget {
  /** Ten digits, no dashes. */
  customerId: string
  /** The manager to sign in through, for accounts reached only through it. Null for accounts the user owns directly. */
  loginCustomerId: string | null
}

export interface GoogleAdsSearch extends GoogleAdsTarget {
  query: string
}

/** One authorised POST. `label` is what the log line calls the request. Throws GoogleAdsError; the detail is logged here. */
async function post({ customerId, loginCustomerId }: GoogleAdsTarget, method: string, body: unknown, label: string): Promise<unknown> {
  if (!/^\d{10}$/.test(customerId) || (loginCustomerId !== null && !/^\d{10}$/.test(loginCustomerId))) throw new GoogleAdsError('failed')
  const env = readEnv()
  const token = await accessToken(env)

  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  if (loginCustomerId) headers['login-customer-id'] = loginCustomerId
  if (env.developerToken) headers['developer-token'] = env.developerToken

  let res: Response
  try {
    res = await fetch(`https://googleads.googleapis.com/${API_VERSION}/customers/${customerId}/${method}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    console.error(`[google-ads] ${customerId} ${label}: request did not complete:`, err instanceof Error ? err.name : 'unknown error')
    throw new GoogleAdsError('failed')
  }

  const answer: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = readApiError(answer)
    const kind = failureKind(res.status, detail)
    // An access token the server no longer accepts should not be offered again.
    if (kind === 'auth') cachedToken = null
    console.error(`[google-ads] ${customerId} ${label}: HTTP ${res.status} ${detail.status} [${detail.codes.join(', ')}] ${detail.message} (request ${detail.requestId || 'unknown'})`)
    throw new GoogleAdsError(kind, detail.codes)
  }
  return answer
}

/**
 * Runs one GAQL query and returns every row. One call is one operation against the daily quota,
 * however many rows come back. Throws GoogleAdsError; the detail is logged here.
 */
export async function searchGoogleAds({ customerId, loginCustomerId, query }: GoogleAdsSearch): Promise<GoogleAdsRow[]> {
  const resource = query.match(/\bFROM\s+(\w+)/i)?.[1] ?? 'unknown'
  return rowsFromStream(await post({ customerId, loginCustomerId }, 'googleAds:searchStream', { query }, resource))
}

export type GoogleAdsMatchType = 'EXACT' | 'PHRASE' | 'BROAD'

/** Everything this app can ask Google to change. Resource names are built by the caller from validated digit ids. */
export type GoogleAdsOperation =
  | { create: { adGroup: string; status: 'ENABLED' | 'PAUSED'; keyword: { text: string; matchType: GoogleAdsMatchType } } }
  | { create: { adGroup: string; negative: true; keyword: { text: string; matchType: GoogleAdsMatchType } } }
  | { create: { campaign: string; negative: true; keyword: { text: string; matchType: GoogleAdsMatchType } } }
  | { update: { resourceName: string; status: 'ENABLED' | 'PAUSED' }; updateMask: 'status' }
  | { update: { resourceName: string; finalUrls: [string] }; updateMask: 'final_urls' }
  /** Micros as a string of digits, the way Google takes an int64. */
  | { update: { resourceName: string; amountMicros: string }; updateMask: 'amount_micros' }
  | { remove: string }

export type GoogleAdsMutateService = 'adGroupCriteria' | 'campaignCriteria' | 'ads' | 'campaigns' | 'adGroups' | 'campaignBudgets'

const RESOURCE_NAME: Record<GoogleAdsMutateService, RegExp> = {
  adGroupCriteria: /^customers\/\d{10}\/adGroupCriteria\/\d{1,20}~\d{1,20}$/,
  campaignCriteria: /^customers\/\d{10}\/campaignCriteria\/\d{1,20}~\d{1,20}$/,
  ads: /^customers\/\d{10}\/ads\/\d{1,20}$/,
  campaigns: /^customers\/\d{10}\/campaigns\/\d{1,20}$/,
  adGroups: /^customers\/\d{10}\/adGroups\/\d{1,20}$/,
  campaignBudgets: /^customers\/\d{10}\/campaignBudgets\/\d{1,20}$/,
}
// What each service may have updated: one field, named in the mask, and nothing else on the object.
const UPDATE_FIELD: Partial<Record<GoogleAdsMutateService, { key: string; mask: string }>> = {
  adGroupCriteria: { key: 'status', mask: 'status' },
  campaigns: { key: 'status', mask: 'status' },
  adGroups: { key: 'status', mask: 'status' },
  ads: { key: 'finalUrls', mask: 'final_urls' },
  campaignBudgets: { key: 'amountMicros', mask: 'amount_micros' },
}
const PARENT_NAME = /^customers\/\d{10}\/(adGroups|campaigns)\/\d{1,20}$/

/**
 * A second lock behind the types: every resource an operation names must sit under this customer
 * and under the service being called, and each service takes only the operations meant for it.
 * A campaign, an ad group and a budget take a single update of their one field: a status can only
 * become ENABLED or PAUSED, so nothing is removed through it, and a budget amount is whole micros above zero.
 */
export function assertOperationsAllowed(customerId: string, service: GoogleAdsMutateService, operations: GoogleAdsOperation[]): void {
  const refuse = (): never => {
    throw new GoogleAdsError('failed')
  }
  if (operations.length < 1 || operations.length > 2) refuse()
  if ((service === 'campaigns' || service === 'adGroups' || service === 'campaignBudgets') && operations.length !== 1) refuse()
  const own = `customers/${customerId}/`
  for (const op of operations) {
    if ('remove' in op) {
      if (service !== 'adGroupCriteria' || !RESOURCE_NAME[service].test(op.remove) || !op.remove.startsWith(own)) refuse()
    } else if ('update' in op) {
      const field = UPDATE_FIELD[service]
      const update: Record<string, unknown> = op.update
      if (!field || op.updateMask !== field.mask || Object.keys(update).sort().join() !== ['resourceName', field.key].sort().join()) refuse()
      if (!RESOURCE_NAME[service].test(op.update.resourceName) || !op.update.resourceName.startsWith(own)) refuse()
      if (field?.key === 'status' && update.status !== 'ENABLED' && update.status !== 'PAUSED') refuse()
      if (field?.key === 'amountMicros' && (typeof update.amountMicros !== 'string' || !/^[1-9]\d{0,14}$/.test(update.amountMicros))) refuse()
    } else {
      const parent = 'adGroup' in op.create ? op.create.adGroup : op.create.campaign
      const rightService = 'adGroup' in op.create ? service === 'adGroupCriteria' : service === 'campaignCriteria'
      if (!rightService || !PARENT_NAME.test(parent) || !parent.startsWith(own)) refuse()
    }
  }
}

/** The request body Google receives. All or nothing: partial failure is always off. */
export function mutateBody(operations: GoogleAdsOperation[], validateOnly: boolean) {
  return { operations, partialFailure: false, validateOnly }
}

/**
 * Sends one mutate request (one operation, or a remove plus a create that land together or not at
 * all). With validateOnly Google checks it and changes nothing. Returns the resource names Google
 * reports, which is an empty list for a validate-only call.
 */
export async function mutateGoogleAds(target: GoogleAdsTarget, service: GoogleAdsMutateService, operations: GoogleAdsOperation[], validateOnly: boolean): Promise<string[]> {
  assertOperationsAllowed(target.customerId, service, operations)
  const answer = await post(target, `${service}:mutate`, mutateBody(operations, validateOnly), `${service}:mutate${validateOnly ? ' (validate only)' : ''}`)
  const results: unknown = answer && typeof answer === 'object' ? (answer as { results?: unknown }).results : undefined
  if (!Array.isArray(results)) return []
  return results.flatMap(result => {
    const name: unknown = result && typeof result === 'object' ? (result as { resourceName?: unknown }).resourceName : undefined
    return typeof name === 'string' ? [name] : []
  })
}
