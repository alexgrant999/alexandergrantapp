export const dynamic = 'force-dynamic'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { SavedReport } from '@/components/dashboard/SavedReport'
import { CALL_MINUTES } from '@/lib/services/booking'
import { getSavedReport } from '@/lib/services/leads'

const WHEN = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export default async function LeadReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const saved = await getSavedReport(id)
  if (!saved) notFound()
  const { report, lead, createdAt } = saved

  return (
    <div>
      <div className="px-8 py-5 border-b border-[#1e1e2e] flex flex-wrap items-center gap-x-6 gap-y-2 print:hidden">
        <Link href="/dashboard/leads" className="inline-flex items-center gap-2 text-sm text-[#6b6b8a] hover:text-[#e8e8f0] transition-colors">
          <ArrowLeft size={16} /> Leads
        </Link>
        <p className="text-sm text-[#e8e8f0]">
          {lead
            ? <>Emailed to {lead.name ? `${lead.name}, ` : ''}{lead.email ? <a href={`mailto:${lead.email}`} className="text-[#6c63ff] hover:underline">{lead.email}</a> : 'an address not on record'}</>
            : 'Read on the site, not emailed'}
          <span className="text-[#6b6b8a]"> · {WHEN.format(createdAt)} New York</span>
        </p>
      </div>
      <SavedReport report={report} callMinutes={CALL_MINUTES} />
    </div>
  )
}
