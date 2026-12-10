import { z } from 'zod'
import { cleanText } from '@/lib/validators/ask'

export type ReportArea = 'search' | 'conversion' | 'speed' | 'trust'
export type ReportFinding = { area: ReportArea; title: string; detail: string; fix: string; severity: 'high' | 'medium' | 'low' }
export type SetupHelp = { title: string; detail: string; href: (typeof HELP_LINKS)[number] }
/** What the page is running, and where Alex could help. Fixed words chosen by the server, never the model's or the page's. */
export type SiteSetup = { checks: { name: string; found: boolean }[]; viaTagManager: boolean; also: string[]; help: SetupHelp[] }
export type SiteReport = {
  url: string
  host: string
  fetchedAt: string
  summary: string
  findings: ReportFinding[]
  firstFix: string
  /** What the page already does well, one sentence each. */
  working: string[]
  /** What a first-time visitor sees on a phone. Only when the model was shown the picture. */
  firstImpression?: string
  /** A page title and Google description the owner could paste in. */
  suggested?: { title: string; description: string }
  setup: SiteSetup
  /** A JPEG data URI of the top of the page on a phone. Missing when it could not be taken. */
  screenshot?: string
}
export type SiteReportRequest = { url: string }
export type SiteReportLead = { email: string; name?: string; company?: string }

export const REPORT_AREAS = ['search', 'conversion', 'speed', 'trust'] as const
export const HELP_LINKS = [
  '/shopify-marketing-for-independent-stores',
  '/custom-booking-software-for-studios',
  '/wix-booking-alternative',
  '/book?source=site-report',
] as const
export const SEVERITIES = ['high', 'medium', 'low'] as const

export const AREA_LABELS: Record<ReportArea, string> = {
  search: 'Search',
  conversion: 'Getting the booking or sale',
  speed: 'Speed',
  trust: 'Trust',
}

// Said in words a shop owner would use, so nothing rests on colour or weight alone.
export const SEVERITY_LABELS: Record<ReportFinding['severity'], string> = {
  high: 'Fix soon',
  medium: 'Worth doing',
  low: 'When you can',
}

export const REPORT_LIMITS = {
  title: 120,
  detail: 900,
  fix: 700,
  summary: 1000,
  firstFix: 500,
  working: 300,
  maxWorking: 4,
  firstImpression: 800,
  suggestedTitle: 120,
  suggestedDescription: 260,
  minFindings: 5,
  maxFindings: 10,
} as const

export const SITE_URL_INVALID = 'Please enter a website address, like yourshop.com.'
export const LEAD_INVALID = 'Please check your email address and try again.'

// Names that only mean something on a private network. Anything else is judged by the address it resolves to.
const LOCAL_NAMES = ['localhost', '.localhost', '.local', '.internal', '.home.arpa']

/**
 * Whether a URL is the kind of address the site report will fetch: http or https on the
 * default port, no credentials, and a host that is an IP literal or a dotted public-looking
 * name. Says nothing about where the name resolves; safe-fetch checks that on every hop.
 */
export function isAllowedUrlShape(url: URL): boolean {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username || url.password || url.port !== '') return false
  const host = url.hostname.replace(/\.$/, '')
  if (!host || host.length > 253) return false
  if (host.startsWith('[') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true
  if (!host.includes('.')) return false
  return !LOCAL_NAMES.some(name => (name.startsWith('.') ? host.endsWith(name) : host === name))
}

/** A typed address as an absolute URL, or null. A bare domain gets https://. The fragment is dropped. */
export function normaliseSiteUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 2048 || /\s/.test(trimmed)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (!isAllowedUrlShape(url)) return null
  url.hostname = url.hostname.replace(/\.$/, '')
  url.hash = ''
  return url.toString()
}

const siteUrl = z
  .string()
  .max(2048, SITE_URL_INVALID)
  .transform((value, ctx) => {
    const url = normaliseSiteUrl(value)
    if (url) return url
    ctx.addIssue({ code: 'custom', message: SITE_URL_INVALID })
    return z.NEVER
  })

export const siteReportRequestSchema = z.object({ url: siteUrl }) satisfies z.ZodType<SiteReportRequest>

export const reportFindingSchema = z.object({
  area: z.enum(REPORT_AREAS),
  title: z.string().min(1).max(REPORT_LIMITS.title),
  detail: z.string().min(1).max(REPORT_LIMITS.detail),
  fix: z.string().min(1).max(REPORT_LIMITS.fix),
  severity: z.enum(SEVERITIES),
}) satisfies z.ZodType<ReportFinding>

/** Only a base64 JPEG data URI, so nothing else can ride in as the picture. About 450 KB at most. */
export const screenshotSchema = z
  .string()
  .max(600_000)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)

export const siteReportSchema = z.object({
  url: z.string().min(1).max(2048),
  host: z.string().min(1).max(253),
  fetchedAt: z.iso.datetime(),
  summary: z.string().min(1).max(REPORT_LIMITS.summary),
  findings: z.array(reportFindingSchema).min(REPORT_LIMITS.minFindings).max(REPORT_LIMITS.maxFindings),
  firstFix: z.string().min(1).max(REPORT_LIMITS.firstFix),
  working: z.array(z.string().min(1).max(REPORT_LIMITS.working)).max(REPORT_LIMITS.maxWorking),
  firstImpression: z.string().min(1).max(REPORT_LIMITS.firstImpression).optional(),
  suggested: z.object({ title: z.string().min(1).max(REPORT_LIMITS.suggestedTitle), description: z.string().min(1).max(REPORT_LIMITS.suggestedDescription) }).optional(),
  setup: z.object({
    checks: z.array(z.object({ name: z.string().max(80), found: z.boolean() })).max(10),
    viaTagManager: z.boolean(),
    also: z.array(z.string().max(40)).max(20),
    help: z.array(z.object({ title: z.string().max(120), detail: z.string().max(500), href: z.enum(HELP_LINKS) })).max(4),
  }),
  screenshot: screenshotSchema.optional(),
}) satisfies z.ZodType<SiteReport>

/** `company` is a honeypot: hidden from people, so only a bot fills it in. */
export const siteReportLeadSchema = z.object({
  email: z
    .string()
    .max(254, LEAD_INVALID)
    .transform(value => value.trim().toLowerCase())
    .pipe(z.email(LEAD_INVALID)),
  name: z
    .string()
    .max(200, 'Please shorten your name.')
    .optional()
    .transform(value => (value ? cleanText(value).replace(/\s+/g, ' ').trim() : ''))
    .pipe(z.string().max(80, 'Please shorten your name.'))
    .transform(value => value || undefined),
  company: z.string().max(500).optional(),
}) satisfies z.ZodType<SiteReportLead>

export function parseSiteReportRequest(body: unknown): { ok: true; data: SiteReportRequest } | { ok: false; error: string } {
  const parsed = siteReportRequestSchema.safeParse(body, { error: () => SITE_URL_INVALID })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? SITE_URL_INVALID }
}

/** Checked before the schema, so a bot that fills the honeypot is never told what else it got wrong. */
export function isHoneypotFilled(body: unknown): boolean {
  if (typeof body !== 'object' || body === null || !('company' in body)) return false
  const company = (body as { company: unknown }).company
  return typeof company === 'string' ? company.trim() !== '' : company !== undefined && company !== null
}

/** The report and its token as the form sent them back. Shape only: the service checks the signature. */
export function parseReturnedReport(body: unknown): { report: SiteReport; token: string } | null {
  const parsed = z.object({ report: siteReportSchema, token: z.string().min(1).max(200) }).safeParse(body)
  return parsed.success ? parsed.data : null
}

export function parseSiteReportLead(body: unknown): { ok: true; data: SiteReportLead } | { ok: false; error: string } {
  const parsed = siteReportLeadSchema.safeParse(body, { error: () => LEAD_INVALID })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? LEAD_INVALID }
}

/** The id of a site_report row (a cuid), as the run route hands it back and the booking link carries it. */
export const RUN_REF_PATTERN = /^[a-z0-9]{20,40}$/

/** How many characters from the end of a run's id go into its report's address. Those characters of a cuid are random. */
const REPORT_KEY_CHARS = 6
const REPORT_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-z0-9]{6}$/

/**
 * The last part of a report's own address: the site's name, then a short key from the run's id,
 * as in `yourshop-com-k3f9x2`. The name is for the reader. The key is what finds the report.
 */
export function reportSlug(ref: string, host: string): string {
  const name = host.toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${name || 'site'}-${ref.slice(-REPORT_KEY_CHARS)}`
}

/** The key from a report's address, or null when the address is not shaped like one. */
export function reportSlugKey(slug: string): string | null {
  return slug.length <= 300 && REPORT_SLUG_PATTERN.test(slug) ? slug.slice(-REPORT_KEY_CHARS) : null
}

/** `clientRef` is the random id the browser made for this run. One that is not a uuid is dropped, never a reason to refuse the report. */
export type SiteReportRun = SiteReportRequest & { clientRef: string | null }
/** `ref` is only a claim: the lead route checks it against the saved run before trusting it. A malformed one is dropped. */
export type SiteReportLeadRequest = SiteReportLead & { ref: string | null }
/** A malformed clientRef reads as null, so the route answers as it would for a run it cannot find, not as if the email were wrong. */
export type SiteReportNotify = SiteReportLead & { clientRef: string | null }

export const siteReportRunSchema = siteReportRequestSchema.extend({
  clientRef: z.uuid().nullable().catch(null),
}) satisfies z.ZodType<SiteReportRun>

export const siteReportLeadRequestSchema = siteReportLeadSchema.extend({
  ref: z.string().regex(RUN_REF_PATTERN).nullable().catch(null),
}) satisfies z.ZodType<SiteReportLeadRequest>

export const siteReportNotifySchema = siteReportLeadSchema.extend({
  clientRef: z.uuid().nullable().catch(null),
}) satisfies z.ZodType<SiteReportNotify>

export function parseSiteReportRun(body: unknown): { ok: true; data: SiteReportRun } | { ok: false; error: string } {
  const parsed = siteReportRunSchema.safeParse(body, { error: () => SITE_URL_INVALID })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? SITE_URL_INVALID }
}

export function parseSiteReportLeadRequest(body: unknown): { ok: true; data: SiteReportLeadRequest } | { ok: false; error: string } {
  const parsed = siteReportLeadRequestSchema.safeParse(body, { error: () => LEAD_INVALID })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? LEAD_INVALID }
}

export function parseSiteReportNotify(body: unknown): { ok: true; data: SiteReportNotify } | { ok: false; error: string } {
  const parsed = siteReportNotifySchema.safeParse(body, { error: () => LEAD_INVALID })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? LEAD_INVALID }
}
