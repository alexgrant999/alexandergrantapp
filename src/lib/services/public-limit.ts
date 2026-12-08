import crypto from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import { cleanText } from '@/lib/validators/ask'
import type { SiteReport } from '@/lib/validators/site-report'

/**
 * Rate limits for the public AI endpoints, and the log Alex reads to see what visitors asked.
 * Brakes on cost and abuse, not business rules. The lead limits also cap how many report emails
 * can go out in a day, since each lead sends one to the address the visitor typed.
 */

export const ASK_PER_IP_PER_HOUR = 20
export const ASK_PER_IP_PER_DAY = 40
export const ASK_PER_DAY = 400
export const SITE_REPORT_PER_IP_PER_HOUR = 5
export const SITE_REPORT_PER_IP_PER_DAY = 10
export const SITE_REPORT_PER_DAY = 100
export const SITE_REPORT_LEAD_PER_IP_PER_HOUR = 3
export const SITE_REPORT_LEAD_PER_IP_PER_DAY = 5
export const SITE_REPORT_LEAD_PER_DAY = 30

export const ENQUIRY_PER_IP_PER_HOUR = 3
export const ENQUIRY_PER_IP_PER_DAY = 5
export const ENQUIRY_PER_DAY = 40

export const INPUT_MAX_CHARS = 1000

export type PublicKind = 'ask' | 'site_report' | 'site_report_lead' | 'enquiry'
export type LimitResult = { ok: true } | { ok: false; reason: 'rate_limited' | 'paused' }
/** As LimitResult, with the id of the row that was logged. */
export type RecordResult = { ok: true; id: string } | { ok: false; reason: 'rate_limited' | 'paused' }

export const LIMITS: Record<PublicKind, { perIpPerHour: number; perIpPerDay: number; perDay: number }> = {
  ask: { perIpPerHour: ASK_PER_IP_PER_HOUR, perIpPerDay: ASK_PER_IP_PER_DAY, perDay: ASK_PER_DAY },
  site_report: { perIpPerHour: SITE_REPORT_PER_IP_PER_HOUR, perIpPerDay: SITE_REPORT_PER_IP_PER_DAY, perDay: SITE_REPORT_PER_DAY },
  site_report_lead: { perIpPerHour: SITE_REPORT_LEAD_PER_IP_PER_HOUR, perIpPerDay: SITE_REPORT_LEAD_PER_IP_PER_DAY, perDay: SITE_REPORT_LEAD_PER_DAY },
  enquiry: { perIpPerHour: ENQUIRY_PER_IP_PER_HOUR, perIpPerDay: ENQUIRY_PER_IP_PER_DAY, perDay: ENQUIRY_PER_DAY },
}

export type LimitCounts = { byIpLastHour: number; byIpLastDay: number; overallLastDay: number }

const TX_OPTIONS = { maxWait: 5_000, timeout: 10_000 }

/**
 * The visitor's own limits first (per hour, then per day), so someone over one is told to wait
 * rather than that the feature is paused. The per-IP daily cap keeps one visitor from using up
 * the overall brake for everyone. Counts are of earlier requests, not including this one. A
 * request with no IP (never the case on Vercel) is held only by the overall brake, as bookings are.
 */
export function decideLimit(kind: PublicKind, counts: LimitCounts): LimitResult {
  const limit = LIMITS[kind]
  if (counts.byIpLastHour >= limit.perIpPerHour || counts.byIpLastDay >= limit.perIpPerDay) return { ok: false, reason: 'rate_limited' }
  if (counts.overallLastDay >= limit.perDay) return { ok: false, reason: 'paused' }
  return { ok: true }
}

/** Same HMAC as booking's, so one visitor's hash matches across CallBooking and PublicRequest. */
export function hashIp(ip: string | null): string | null {
  if (!ip) return null
  return crypto
    .createHmac('sha256', process.env.SESSION_SECRET ?? '')
    .update(`ip:${ip}`)
    .digest('hex')
    .slice(0, 32)
}

/**
 * x-vercel-forwarded-for is set by Vercel and cannot be spoofed by the client. In
 * x-forwarded-for the client can prepend anything, so only the last entry (added by the
 * nearest proxy) is trusted. Same order as the booking action.
 */
export function clientIp(headers: Headers): string | null {
  return (
    headers.get('x-vercel-forwarded-for')?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ||
    null
  )
}

export function capInput(input: string): string {
  return Array.from(cleanText(input)).slice(0, INPUT_MAX_CHARS).join('')
}

/**
 * Checks the limits and, if the request may go ahead, logs it. Runs under an advisory lock
 * per kind so two requests cannot both read a count just under a limit and both insert.
 * Refused requests are not logged, so a flood from one address cannot use up the daily brake
 * for everyone else.
 */
export async function checkAndRecord(kind: PublicKind, ip: string | null, input: string): Promise<RecordResult> {
  const ipHash = hashIp(ip)
  const now = Date.now()
  const hourAgo = new Date(now - 60 * 60_000)
  const dayAgo = new Date(now - 24 * 60 * 60_000)

  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`public-request:${kind}`}))`
    const byIpLastHour = ipHash ? await tx.publicRequest.count({ where: { kind, ipHash, createdAt: { gte: hourAgo } } }) : 0
    const byIpLastDay = ipHash ? await tx.publicRequest.count({ where: { kind, ipHash, createdAt: { gte: dayAgo } } }) : 0
    const overallLastDay = await tx.publicRequest.count({ where: { kind, createdAt: { gte: dayAgo } } })
    const decision = decideLimit(kind, { byIpLastHour, byIpLastDay, overallLastDay })
    if (!decision.ok) return decision
    const row = await tx.publicRequest.create({ data: { kind, ipHash, input: capInput(input) }, select: { id: true } })
    return { ok: true, id: row.id }
  }, TX_OPTIONS)
}

/**
 * Keeps the report beside its request so Alex can read it in the dashboard. Never throws: the
 * visitor already has their report, and a failed save must not take it away from them.
 */
export async function saveReport(id: string, report: SiteReport): Promise<void> {
  try {
    await prisma.publicRequest.update({ where: { id }, data: { report } })
  } catch (err) {
    console.error('[public-request] report not saved', err)
  }
}
