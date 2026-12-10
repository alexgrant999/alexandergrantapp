import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { reportSlug, reportSlugKey, siteReportSchema, type SiteReport } from '@/lib/validators/site-report'

export type ParsedLead = { url: string; name: string | null; email: string | null }

/** Reads back the line the lead route logs: `<url> from <name> <email>`, name optional. */
export function parseLeadInput(input: string): ParsedLead {
  const match = input.match(/^(.*) from (.*)<([^<>]*)>$/)
  if (!match) return { url: input, name: null, email: null }
  return { url: match[1].trim(), name: match[2].trim() || null, email: match[3].trim() || null }
}

export const PAGE_SIZE = 25

export type Tone = 'good' | 'bad' | 'waiting' | 'plain'
export type StatusWording = { label: string; tone: Tone }

/**
 * Where the report email for a lead stands. `to` starts the line on the report page, ahead of the
 * name and address. Rows from before status was kept say only that the email was asked for.
 */
export function leadStatus(status: string | null): StatusWording & { to: string; canRetry: boolean } {
  switch (status) {
    case 'sent': return { label: 'Emailed', to: 'Emailed to', tone: 'good', canRetry: false }
    case 'failed': return { label: 'Email failed', to: 'Email failed to', tone: 'bad', canRetry: true }
    case 'pending':
    case 'sending': return { label: 'Waiting for the report', to: 'Waiting for the report, then emailing', tone: 'waiting', canRetry: false }
    case 'no_report': return { label: 'Report could not be written', to: 'Report could not be written, nothing sent to', tone: 'bad', canRetry: false }
    default: return { label: 'Asked for by email', to: 'Asked for by email by', tone: 'plain', canRetry: false }
  }
}

/** What the Report column says for a run with no saved report to open. */
export function runStatus(status: string | null): StatusWording {
  if (status === 'failed') return { label: 'Report failed', tone: 'bad' }
  return { label: 'Not saved', tone: 'plain' }
}

/** Whether the notice about an enquiry reached Alex's inbox. */
export function enquiryStatus(status: string | null): StatusWording | null {
  if (status === 'sent') return { label: 'Notice emailed to you', tone: 'good' }
  if (status === 'failed') return { label: 'Notice email failed, this is the only copy', tone: 'bad' }
  return null
}

/** A page number from the query string. Anything that is not a whole number from 1 up is page 1. */
export function parsePageParam(value: string | string[] | undefined): number {
  if (typeof value !== 'string' || !/^[1-9]\d{0,5}$/.test(value)) return 1
  return Number(value)
}

export function pageCount(total: number, size = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size))
}

export const LISTS = ['enquiries', 'leads', 'reports', 'questions'] as const
export type ListKey = (typeof LISTS)[number]
export type Pages = Record<ListKey, number>

export function parsePages(params: Record<string, string | string[] | undefined>): Pages {
  return { enquiries: parsePageParam(params.enquiries), leads: parsePageParam(params.leads), reports: parsePageParam(params.reports), questions: parsePageParam(params.questions) }
}

/** The address for one list's page, keeping the other lists where they are. Page 1 is left out. */
export function pageHref(pages: Pages, key: ListKey, page: number): string {
  const query = LISTS.map(k => [k, k === key ? page : pages[k]] as const)
    .filter(([, n]) => n > 1)
    .map(([k, n]) => `${k}=${n}`)
    .join('&')
  return `/dashboard/leads${query ? `?${query}` : ''}#${key}`
}

type LeadColumns = { input: string; email: string | null; name: string | null }

/** A lead's address, name and email. Rows from before the columns existed only have the logged line. */
export function leadContact(row: LeadColumns): ParsedLead {
  const parsed = parseLeadInput(row.input)
  return { url: parsed.url, name: row.name ?? parsed.name, email: row.email ?? parsed.email }
}

type RunLead = LeadColumns & { reportRef: string | null }

/**
 * The email for each run, keyed by run id. Only a lead that points at the run through reportRef
 * counts: two visitors on one network never share an address. Pass leads newest first, the newest wins.
 */
export function emailsByRun(leads: RunLead[]): Map<string, { name: string | null; email: string }> {
  const byRun = new Map<string, { name: string | null; email: string }>()
  for (const lead of leads) {
    if (!lead.reportRef || byRun.has(lead.reportRef)) continue
    const { name, email } = leadContact(lead)
    if (email) byRun.set(lead.reportRef, { name, email })
  }
  return byRun
}

const LIST_COLUMNS = { id: true, input: true, email: true, name: true, status: true, reportRef: true, createdAt: true } as const

function pageOf(kind: string, page: number) {
  // The report column is left out here: each one can carry a screenshot of a few hundred KB.
  return prisma.publicRequest.findMany({
    where: { kind },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: LIST_COLUMNS,
  })
}

export async function listLeads(asked: Pages) {
  const totals = await prisma.publicRequest.groupBy({ by: ['kind'], _count: true })
  const total = (kind: string) => totals.find(t => t.kind === kind)?._count ?? 0
  const counts = { enquiries: total('enquiry'), leads: total('site_report_lead'), reports: total('site_report'), questions: total('ask') }
  const pages: Pages = {
    enquiries: Math.min(asked.enquiries, pageCount(counts.enquiries)),
    leads: Math.min(asked.leads, pageCount(counts.leads)),
    reports: Math.min(asked.reports, pageCount(counts.reports)),
    questions: Math.min(asked.questions, pageCount(counts.questions)),
  }

  const [enquiries, leads, runs, questions] = await Promise.all([
    pageOf('enquiry', pages.enquiries),
    pageOf('site_report_lead', pages.leads),
    pageOf('site_report', pages.reports),
    pageOf('ask', pages.questions),
  ])

  const runIds = runs.map(r => r.id)
  const leadIds = leads.map(l => l.id)
  const refs = leads.flatMap(l => (l.reportRef ? [l.reportRef] : []))
  const [saved, runLeads] = await Promise.all([
    prisma.publicRequest.findMany({ where: { id: { in: [...runIds, ...leadIds, ...refs] }, report: { not: Prisma.DbNull } }, select: { id: true } }),
    prisma.publicRequest.findMany({
      where: { kind: 'site_report_lead', reportRef: { in: runIds } },
      orderBy: { createdAt: 'desc' },
      select: { input: true, email: true, name: true, reportRef: true },
    }),
  ])
  const hasReport = new Set(saved.map(r => r.id))
  const byRun = emailsByRun(runLeads)

  return {
    counts,
    pages,
    enquiries: enquiries.map(e => ({ id: e.id, createdAt: e.createdAt, question: e.input, name: e.name, email: e.email, status: e.status })),
    leads: leads.map(l => ({ id: l.id, createdAt: l.createdAt, status: l.status, hasReport: hasReport.has(l.reportRef ?? l.id), ...leadContact(l) })),
    reports: runs.map(r => ({ id: r.id, createdAt: r.createdAt, url: r.input, status: r.status, hasReport: hasReport.has(r.id), lead: byRun.get(r.id) ?? null })),
    questions: questions.map(q => ({ id: q.id, createdAt: q.createdAt, question: q.input })),
  }
}

/** A stored report, or null when it does not fit the shape the report view draws. */
export function readStoredReport(value: unknown): SiteReport | null {
  const parsed = siteReportSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/**
 * The report behind a /site-report/<slug> link with the id of its run, or null. The slug comes from
 * the address bar, so only a real site_report row whose own slug is exactly this one counts, and
 * nothing about who ran it or asked for it by email is read.
 */
export async function getSharedReport(slug: string): Promise<{ ref: string; report: SiteReport } | null> {
  const key = reportSlugKey(slug)
  if (!key) return null
  const rows = await prisma.publicRequest.findMany({
    where: { kind: 'site_report', id: { endsWith: key }, report: { not: Prisma.DbNull } },
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: { id: true, report: true },
  })
  for (const row of rows) {
    const report = readStoredReport(row.report)
    if (report && reportSlug(row.id, report.host) === slug) return { ref: row.id, report }
  }
  return null
}

/**
 * One request and the report saved with it. Null when there is no such request or no readable report.
 * A lead with a reportRef keeps no copy of its own, so its report is read from the run it points at.
 * A run brings along the newest lead that points at it, if any.
 */
export async function getSavedReport(id: string) {
  const row = await prisma.publicRequest.findUnique({ where: { id } })
  if (!row) return null

  if (row.kind === 'site_report_lead') {
    const source = row.reportRef ? await prisma.publicRequest.findUnique({ where: { id: row.reportRef }, select: { report: true } }) : row
    const report = readStoredReport(source?.report)
    if (!report) return null
    const { name, email } = leadContact(row)
    return { createdAt: row.createdAt, report, lead: { id: row.id, name, email, status: row.status } }
  }

  const report = readStoredReport(row.report)
  if (!report) return null
  const lead = row.kind === 'site_report'
    ? await prisma.publicRequest.findFirst({
        where: { kind: 'site_report_lead', reportRef: row.id },
        orderBy: { createdAt: 'desc' },
        select: { id: true, input: true, email: true, name: true, status: true },
      })
    : null
  return { createdAt: row.createdAt, report, lead: lead && { id: lead.id, status: lead.status, name: leadContact(lead).name, email: leadContact(lead).email } }
}
