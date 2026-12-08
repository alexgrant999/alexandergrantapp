export const dynamic = 'force-dynamic'
import Link from 'next/link'
import { listLeads } from '@/lib/services/leads'

const WHEN = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

const TH = 'text-left px-6 py-4 text-xs font-medium text-[#6b6b8a] uppercase tracking-wider'
const ROW = 'border-b border-[#1e1e2e] last:border-0 hover:bg-[#1a1a24] transition-colors'
const LINK = 'text-[#6c63ff] hover:underline break-all'

export default async function LeadsPage() {
  const { leads, reports, questions, counts } = await listLeads()

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[#e8e8f0]">Leads</h1>
          <p className="text-[#6b6b8a] text-sm mt-1">What visitors did on the public site. Times are New York.</p>
        </div>
        <div className="flex gap-3">
          <Stat label="Left an email" value={counts.leads} tone="#3ecf8e" />
          <Stat label="Reports run" value={counts.reports} tone="#6c63ff" />
          <Stat label="Questions" value={counts.questions} tone="#d9b87a" />
        </div>
      </div>

      <Section title="Asked for their report by email" empty="Nobody has asked for a report by email yet." count={leads.length} head={['Who', 'Site', 'Report', 'When']}>
        {leads.map(l => (
          <tr key={l.id} className={ROW}>
            <td className="px-6 py-4 text-sm">
              {l.name && <p className="font-medium text-[#e8e8f0]">{l.name}</p>}
              {l.email ? <a href={`mailto:${l.email}`} className={LINK}>{l.email}</a> : <span className="text-[#6b6b8a]">No email on record</span>}
            </td>
            <td className="px-6 py-4 text-sm"><SiteLink url={l.url} /></td>
            <td className="px-6 py-4 text-sm whitespace-nowrap"><ReportLink id={l.id} saved={l.hasReport} /></td>
            <td className="px-6 py-4 text-sm text-[#6b6b8a] whitespace-nowrap">{WHEN.format(l.createdAt)}</td>
          </tr>
        ))}
      </Section>

      <Section title="Site reports run" empty="No site reports have been run yet." count={reports.length} head={['Site', 'Visitor', 'Report', 'When']}>
        {reports.map(r => (
          <tr key={r.id} className={ROW}>
            <td className="px-6 py-4 text-sm"><SiteLink url={r.url} /></td>
            <td className="px-6 py-4 text-sm text-[#6b6b8a]">{r.email ?? 'Did not leave an email'}</td>
            <td className="px-6 py-4 text-sm whitespace-nowrap"><ReportLink id={r.id} saved={r.hasReport} /></td>
            <td className="px-6 py-4 text-sm text-[#6b6b8a] whitespace-nowrap">{WHEN.format(r.createdAt)}</td>
          </tr>
        ))}
      </Section>

      <Section title="Ask box questions" empty="Nobody has used the ask box yet." count={questions.length} head={['Question', 'When']}>
        {questions.map(q => (
          <tr key={q.id} className={ROW}>
            <td className="px-6 py-4 text-sm text-[#e8e8f0] whitespace-pre-wrap">{q.question}</td>
            <td className="px-6 py-4 text-sm text-[#6b6b8a] whitespace-nowrap align-top">{WHEN.format(q.createdAt)}</td>
          </tr>
        ))}
      </Section>
    </div>
  )
}

function Section({ title, empty, count, head, children }: { title: string; empty: string; count: number; head: string[]; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="text-sm font-semibold text-[#e8e8f0] mb-3">{title}</h2>
      <div className="bg-[#16161f] border border-[#1e1e2e] rounded-2xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[#1e1e2e]">
              {head.map(h => <th key={h} className={TH}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {count === 0 && (
              <tr>
                <td colSpan={head.length} className="text-center py-12 text-[#6b6b8a] text-sm">{empty}</td>
              </tr>
            )}
            {children}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ReportLink({ id, saved }: { id: string; saved: boolean }) {
  if (!saved) return <span className="text-[#6b6b8a]">Not saved</span>
  return <Link href={`/dashboard/leads/${id}`} className="text-[#6c63ff] hover:underline">View report</Link>
}

function SiteLink({ url }: { url: string }) {
  if (!/^https?:\/\//.test(url)) return <span className="text-[#e8e8f0] break-all">{url}</span>
  return <a href={url} target="_blank" rel="noopener noreferrer" className={LINK}>{url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="bg-[#16161f] border border-[#1e1e2e] rounded-xl px-5 py-3 text-center min-w-[96px]">
      <p className="text-2xl font-bold" style={{ color: tone }}>{value}</p>
      <p className="text-xs text-[#6b6b8a] mt-0.5">{label}</p>
    </div>
  )
}
