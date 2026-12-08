import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { siteReportSchema, type SiteReport } from '@/lib/validators/site-report'

export type ParsedLead = { url: string; name: string | null; email: string | null }

/** Reads back the line the lead route logs: `<url> from <name> <email>`, name optional. */
export function parseLeadInput(input: string): ParsedLead {
  const match = input.match(/^(.*) from (.*)<([^<>]*)>$/)
  if (!match) return { url: input, name: null, email: null }
  return { url: match[1].trim(), name: match[2].trim() || null, email: match[3].trim() || null }
}

const RECENT = 200

export async function listLeads() {
  // The report column is left out here: each one can carry a screenshot of a few hundred KB.
  const [rows, counts] = await Promise.all([
    prisma.publicRequest.findMany({ orderBy: { createdAt: 'desc' }, take: RECENT, select: { id: true, kind: true, ipHash: true, input: true, createdAt: true } }),
    prisma.publicRequest.groupBy({ by: ['kind'], _count: true }),
  ])
  const saved = await prisma.publicRequest.findMany({ where: { id: { in: rows.map(r => r.id) }, report: { not: Prisma.DbNull } }, select: { id: true } })
  const hasReport = new Set(saved.map(r => r.id))

  const leads = rows
    .filter(r => r.kind === 'site_report_lead')
    .map(r => ({ id: r.id, createdAt: r.createdAt, ipHash: r.ipHash, hasReport: hasReport.has(r.id), ...parseLeadInput(r.input) }))

  // A report run has no email of its own, so it borrows one from a lead left by the same visitor.
  const emailByIp = new Map<string, string>()
  for (const lead of leads) {
    if (lead.ipHash && lead.email && !emailByIp.has(lead.ipHash)) emailByIp.set(lead.ipHash, lead.email)
  }

  const count = (kind: string) => counts.find(c => c.kind === kind)?._count ?? 0

  return {
    leads,
    reports: rows
      .filter(r => r.kind === 'site_report')
      .map(r => ({ id: r.id, createdAt: r.createdAt, url: r.input, hasReport: hasReport.has(r.id), email: r.ipHash ? (emailByIp.get(r.ipHash) ?? null) : null })),
    questions: rows.filter(r => r.kind === 'ask').map(r => ({ id: r.id, createdAt: r.createdAt, question: r.input })),
    counts: { leads: count('site_report_lead'), reports: count('site_report'), questions: count('ask') },
  }
}

/** A stored report, or null when it does not fit the shape the report view draws. */
export function readStoredReport(value: unknown): SiteReport | null {
  const parsed = siteReportSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/** One request and the report saved with it. Null when there is no such request or no readable report. */
export async function getSavedReport(id: string) {
  const row = await prisma.publicRequest.findUnique({ where: { id } })
  const report = row && readStoredReport(row.report)
  if (!row || !report) return null
  return { createdAt: row.createdAt, report, lead: row.kind === 'site_report_lead' ? parseLeadInput(row.input) : null }
}
