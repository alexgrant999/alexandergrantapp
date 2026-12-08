import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { checkAndRecord } from '@/lib/services/public-limit'
import { sendSiteReportLead } from '@/lib/services/site-report'
import { siteReportSchema, type SiteReport, type SiteReportLead } from '@/lib/validators/site-report'

/**
 * A visitor asking for a site report by email, tied to the run (the site_report row) it came from.
 * A request from the finished page sends at once. One left while the report is still being written
 * waits as 'pending' and is sent by whichever of the run route and the notify route sees both the
 * report and the request first. Every send goes through one conditional update, so it happens once.
 */

/** Report emails to one address in a day, across every visitor. Repeats of the same report are not counted, they are not sent. */
export const REPORT_EMAILS_PER_RECIPIENT_PER_DAY = 3
/** How long after a run starts the visitor can leave an email for it. Longer than any run lasts. */
export const NOTIFY_WINDOW_MS = 60 * 60_000
const DAY_MS = 24 * 60 * 60_000
const TX_OPTIONS = { maxWait: 5_000, timeout: 10_000 }

export type LeadStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'no_report'
/** Emails that went out or are on their way. A failed one did not reach the address, so it does not count. */
const LIVE: LeadStatus[] = ['pending', 'sending', 'sent']

export const LEAD_ERRORS = {
  rate_limited: 'You have asked for a few reports by email already. Please try again later.',
  expired: 'That report is too old to send. Read the page again, then ask for it by email.',
  paused: 'Requests are paused for today. Please email alexandergrantapp@gmail.com instead.',
  unavailable: 'Your request could not be sent just now. Please email alexandergrantapp@gmail.com instead.',
  no_run: 'I could not find that report any more. Please run it again and leave your email while it is being written.',
  no_report: 'That report could not be written, so there is nothing to email. Please try again in a minute.',
}

/** What a request to email a report came to. The routes turn each into an answer. */
export type LeadOutcome = 'ok' | 'rate_limited' | 'paused' | 'send_failed' | 'no_run' | 'no_report'

/** The line logged as the request's input. The dashboard reads it back, so its shape never changes. */
export function leadInputLine(url: string, lead: SiteReportLead): string {
  return `${url} from ${lead.name ? `${lead.name} ` : ''}<${lead.email}>`
}

export type LeadDecision = { kind: 'send'; id: string } | { kind: 'duplicate' } | { kind: 'capped' }

/**
 * Whether a new request (row `newId`) to email a report may go ahead. `sameRun` are the live rows
 * from the last day for the same report and address, `toRecipient` how many live rows went to the
 * address in that day, neither counting the new one. A report already sent or sending is not sent
 * again, and the visitor is told it worked. One still waiting is taken over rather than doubled, so
 * the caller tries to send that row instead. A repeat is settled before the cap, so it never reads
 * as a refusal.
 */
export function decideLead(newId: string, sameRun: { id: string; status: string | null }[], toRecipient: number): LeadDecision {
  if (sameRun.some(row => row.status === 'sending' || row.status === 'sent')) return { kind: 'duplicate' }
  const waiting = sameRun.find(row => row.status === 'pending')
  if (waiting) return { kind: 'send', id: waiting.id }
  if (toRecipient >= REPORT_EMAILS_PER_RECIPIENT_PER_DAY) return { kind: 'capped' }
  return { kind: 'send', id: newId }
}

type LeadTarget = { reportRef: string } | { report: SiteReport }

/**
 * Settles the row checkAndRecord just logged against the other requests to the same address, under
 * a lock on the address so two requests at once cannot both pass the cap or both send. The row is
 * filled in and left 'pending' when it goes ahead, and deleted when it does not: a repeat or a
 * capped request is not a new lead, and should not use up the visitor's own limits.
 */
async function admitLead(rowId: string, lead: SiteReportLead, target: LeadTarget, now: number): Promise<LeadDecision> {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`site-report-email:${lead.email}`}))`
    const recent: Prisma.PublicRequestWhereInput = {
      kind: 'site_report_lead',
      email: lead.email,
      status: { in: LIVE },
      createdAt: { gte: new Date(now - DAY_MS) },
      id: { not: rowId },
    }
    // Without a run to point at, the same report is the one for the same page written at the same moment.
    const sameReport: Prisma.PublicRequestWhereInput =
      'reportRef' in target
        ? { reportRef: target.reportRef }
        : { reportRef: null, AND: [{ report: { path: ['url'], equals: target.report.url } }, { report: { path: ['fetchedAt'], equals: target.report.fetchedAt } }] }
    const toRecipient = await tx.publicRequest.count({ where: recent })
    const sameRun = await tx.publicRequest.findMany({ where: { ...recent, ...sameReport }, orderBy: { createdAt: 'asc' }, select: { id: true, status: true } })

    const decision = decideLead(rowId, sameRun, toRecipient)
    if (decision.kind === 'send' && decision.id === rowId) {
      await tx.publicRequest.update({
        where: { id: rowId },
        data: { email: lead.email, name: lead.name ?? null, status: 'pending', ...('reportRef' in target ? { reportRef: target.reportRef } : { report: target.report }) },
      })
    } else {
      await tx.publicRequest.delete({ where: { id: rowId } })
    }
    return decision
  }, TX_OPTIONS)
}

/**
 * Sends one row's email if this caller is the one that moves it out of `from`. The claim is a
 * single conditional update, so the run route, the notify route and a retry can all try at once
 * and only one sends. 'taken' means someone else has it.
 */
async function deliverLead(id: string, from: 'pending' | 'failed', lead: SiteReportLead, report: SiteReport, ref: string | null): Promise<'sent' | 'failed' | 'taken'> {
  const claimed = await prisma.publicRequest.updateMany({ where: { id, status: from }, data: { status: 'sending' } })
  if (claimed.count !== 1) return 'taken'
  const sent = await sendSiteReportLead(lead, report, ref ?? undefined)
  try {
    await prisma.publicRequest.update({ where: { id }, data: { status: sent ? 'sent' : 'failed' } })
  } catch (err) {
    // The email's fate is known and the visitor is told it. The row is left 'sending' for Alex to see.
    console.error('[site-report-leads] status not saved after sending', id, err)
  }
  return sent ? 'sent' : 'failed'
}

/**
 * A request from the finished page, with the signed report the page holds. `ref` is the run the page
 * says it came from, trusted only when that run saved this very report. Without it the report is
 * copied onto the lead row as before. Throws when the database cannot be reached.
 */
export async function emailReportNow(ip: string | null, lead: SiteReportLead, report: SiteReport, ref: string | null, now = Date.now()): Promise<LeadOutcome> {
  const run = ref
    ? await prisma.publicRequest.findFirst({
        where: { id: ref, kind: 'site_report', AND: [{ report: { path: ['url'], equals: report.url } }, { report: { path: ['fetchedAt'], equals: report.fetchedAt } }] },
        select: { id: true },
      })
    : null
  const reportRef = run?.id ?? null

  const limit = await checkAndRecord('site_report_lead', ip, leadInputLine(report.url, lead))
  if (!limit.ok) return limit.reason
  const decision = await admitLead(limit.id, lead, reportRef ? { reportRef } : { report }, now)
  if (decision.kind !== 'send') return decision.kind === 'capped' ? 'rate_limited' : 'ok'
  return (await deliverLead(decision.id, 'pending', lead, report, reportRef)) === 'failed' ? 'send_failed' : 'ok'
}

/**
 * A request left while the report is still being written, found by the id the visitor's browser
 * made for the run. Waits as 'pending' unless the report is already there. Throws when the
 * database cannot be reached.
 */
export async function emailReportWhenReady(ip: string | null, lead: SiteReportLead, clientRef: string, now = Date.now()): Promise<LeadOutcome> {
  const run = await prisma.publicRequest.findFirst({
    where: { kind: 'site_report', clientRef, createdAt: { gte: new Date(now - NOTIFY_WINDOW_MS) } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, input: true },
  })
  if (!run) return 'no_run'

  const limit = await checkAndRecord('site_report_lead', ip, leadInputLine(run.input, lead))
  if (!limit.ok) return limit.reason
  const decision = await admitLead(limit.id, lead, { reportRef: run.id }, now)
  if (decision.kind !== 'send') return decision.kind === 'capped' ? 'rate_limited' : 'ok'

  // Read only after the pending row is written. The run route saves its report before it looks for
  // pending rows, so between the two of them one always sees the other.
  const latest = await prisma.publicRequest.findUnique({ where: { id: run.id }, select: { status: true, report: true } })
  const report = siteReportSchema.safeParse(latest?.report)
  if (report.success) return (await deliverLead(decision.id, 'pending', lead, report.data, run.id)) === 'failed' ? 'send_failed' : 'ok'
  if (latest?.status === 'failed') {
    await prisma.publicRequest.updateMany({ where: { id: decision.id, status: 'pending' }, data: { status: 'no_report' } })
    return 'no_report'
  }
  return 'ok'
}

/** Notes the browser's id for a run, so the visitor can leave an email while it is written. Never throws. */
export async function attachClientRef(runId: string, clientRef: string): Promise<void> {
  try {
    await prisma.publicRequest.update({ where: { id: runId }, data: { clientRef } })
  } catch (err) {
    console.error('[site-report-leads] client ref not saved', err)
  }
}

/**
 * Keeps the report on its run and marks it done, in one write. Must finish before the run route
 * looks for pending requests. Never throws: the visitor already has their report.
 */
export async function finishRun(runId: string, report: SiteReport): Promise<void> {
  try {
    await prisma.publicRequest.update({ where: { id: runId }, data: { report, status: 'done' } })
  } catch (err) {
    console.error('[site-report-leads] report not saved', err)
  }
}

/** Sends the report to everyone who left an email while it was being written. Never throws. */
export async function sendWaitingLeads(runId: string, report: SiteReport): Promise<void> {
  let waiting: { id: string; email: string | null; name: string | null }[]
  try {
    waiting = await prisma.publicRequest.findMany({ where: { kind: 'site_report_lead', reportRef: runId, status: 'pending' }, select: { id: true, email: true, name: true } })
  } catch (err) {
    console.error('[site-report-leads] waiting requests not read', err)
    return
  }
  for (const row of waiting) {
    if (!row.email) continue
    try {
      await deliverLead(row.id, 'pending', { email: row.email, name: row.name ?? undefined }, report, runId)
    } catch (err) {
      console.error('[site-report-leads] waiting email not sent', row.id, err)
    }
  }
}

/** Marks a run failed, then tells anyone waiting on it that no report is coming. Never throws. */
export async function failRun(runId: string): Promise<void> {
  try {
    await prisma.publicRequest.update({ where: { id: runId }, data: { status: 'failed' } })
    await prisma.publicRequest.updateMany({ where: { kind: 'site_report_lead', reportRef: runId, status: 'pending' }, data: { status: 'no_report' } })
  } catch (err) {
    console.error('[site-report-leads] failed run not recorded', err)
  }
}

/**
 * Sends the report email again for a lead whose send failed, from Alex's dashboard. The report is
 * the lead's own copy, or its run's. Not held to the visitor limits: only Alex can call it, and only
 * a 'failed' row qualifies. ok is true once the email went out.
 */
export async function resendLeadEmail(leadId: string): Promise<{ ok: boolean }> {
  const row = await prisma.publicRequest.findUnique({ where: { id: leadId }, select: { kind: true, status: true, email: true, name: true, report: true, reportRef: true } })
  if (!row || row.kind !== 'site_report_lead' || row.status !== 'failed' || !row.email) return { ok: false }
  const stored = row.reportRef ? (await prisma.publicRequest.findUnique({ where: { id: row.reportRef }, select: { report: true } }))?.report : row.report
  const report = siteReportSchema.safeParse(stored)
  if (!report.success) return { ok: false }
  const result = await deliverLead(leadId, 'failed', { email: row.email, name: row.name ?? undefined }, report.data, row.reportRef)
  return { ok: result === 'sent' }
}
