import { prisma } from '@/lib/db/prisma'

export type ParsedLead = { url: string; name: string | null; email: string | null }

/** Reads back the line the lead route logs: `<url> from <name> <email>`, name optional. */
export function parseLeadInput(input: string): ParsedLead {
  const match = input.match(/^(.*) from (.*)<([^<>]*)>$/)
  if (!match) return { url: input, name: null, email: null }
  return { url: match[1].trim(), name: match[2].trim() || null, email: match[3].trim() || null }
}

const RECENT = 200

export async function listLeads() {
  const [rows, counts] = await Promise.all([
    prisma.publicRequest.findMany({ orderBy: { createdAt: 'desc' }, take: RECENT }),
    prisma.publicRequest.groupBy({ by: ['kind'], _count: true }),
  ])

  const leads = rows.filter(r => r.kind === 'site_report_lead').map(r => ({ id: r.id, createdAt: r.createdAt, ipHash: r.ipHash, ...parseLeadInput(r.input) }))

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
      .map(r => ({ id: r.id, createdAt: r.createdAt, url: r.input, email: r.ipHash ? (emailByIp.get(r.ipHash) ?? null) : null })),
    questions: rows.filter(r => r.kind === 'ask').map(r => ({ id: r.id, createdAt: r.createdAt, question: r.input })),
    counts: { leads: count('site_report_lead'), reports: count('site_report'), questions: count('ask') },
  }
}
