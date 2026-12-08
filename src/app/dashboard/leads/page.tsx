export const dynamic = 'force-dynamic'
import Link from 'next/link'
import { LeadRetryButton } from '@/components/dashboard/LeadRetryButton'
import { enquiryStatus, leadStatus, listLeads, pageCount, pageHref, parsePages, runStatus, type ListKey, type Pages, type Tone } from '@/lib/services/leads'

const WHEN = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

// Secondary text is #c8c8d8 and links #8b85ff: #6b6b8a and #6c63ff read under 4.5 to 1 on these panels.
const MUTED = 'text-[#c8c8d8]'
const LINK = 'text-[#8b85ff] hover:underline break-all'
const TONE: Record<Tone, string> = { good: 'text-[#3ecf8e]', bad: 'text-[#e07a7a]', waiting: 'text-[#d9b87a]', plain: MUTED }

// Below lg a row is a stacked block, so nothing is cut off on a phone. From lg up it is a table row.
const ROW = 'block px-4 py-4 lg:table-row lg:p-0 border-b border-[#1e1e2e] last:border-0 hover:bg-[#1a1a24] transition-colors'
const CELL = 'block py-0.5 text-sm lg:table-cell lg:px-6 lg:py-4 lg:align-top'
const TH = `text-left px-6 py-4 text-xs font-medium ${MUTED} uppercase tracking-wider`

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { enquiries, leads, reports, questions, counts, pages } = await listLeads(parsePages(await searchParams))

  return (
    <div className="p-4 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[#e8e8f0]">Leads</h1>
          <p className={`${MUTED} text-sm mt-1`}>What visitors did on the public site. Times are New York.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <Stat label="Enquiries" value={counts.enquiries} tone="#e8e8f0" />
          <Stat label="Left an email" value={counts.leads} tone="#3ecf8e" />
          <Stat label="Reports run" value={counts.reports} tone="#8b85ff" />
          <Stat label="Questions" value={counts.questions} tone="#d9b87a" />
        </div>
      </div>

      <Section list="enquiries" title="Asked me by email" empty="Nobody has sent a question by email yet." rows={enquiries.length} total={counts.enquiries} pages={pages} head={['Who', 'Question', 'When']}>
        {enquiries.map(e => {
          const notice = enquiryStatus(e.status)
          return (
            <tr key={e.id} className={ROW}>
              <td className={CELL}><Who name={e.name} email={e.email} /></td>
              <td className={CELL}>
                <p className="text-[#e8e8f0] whitespace-pre-wrap break-words">{e.question}</p>
                {notice && <p className={`mt-1 ${TONE[notice.tone]}`}>{notice.label}</p>}
              </td>
              <td className={`${CELL} ${MUTED} lg:whitespace-nowrap`}>{WHEN.format(e.createdAt)}</td>
            </tr>
          )
        })}
      </Section>

      <Section list="leads" title="Asked for their report by email" empty="Nobody has asked for a report by email yet." rows={leads.length} total={counts.leads} pages={pages} head={['Who', 'Site', 'Report', 'When']}>
        {leads.map(l => {
          const status = leadStatus(l.status)
          return (
            <tr key={l.id} className={ROW}>
              <td className={CELL}><Who name={l.name} email={l.email} /></td>
              <td className={CELL}><SiteLink url={l.url} /></td>
              <td className={CELL}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className={TONE[status.tone]}>{status.label}</span>
                  {l.hasReport && <ReportLink id={l.id} />}
                  {status.canRetry && <LeadRetryButton leadId={l.id} />}
                </div>
              </td>
              <td className={`${CELL} ${MUTED} lg:whitespace-nowrap`}>{WHEN.format(l.createdAt)}</td>
            </tr>
          )
        })}
      </Section>

      <Section list="reports" title="Site reports run" empty="No site reports have been run yet." rows={reports.length} total={counts.reports} pages={pages} head={['Site', 'Visitor', 'Report', 'When']}>
        {reports.map(r => {
          const status = runStatus(r.status)
          return (
            <tr key={r.id} className={ROW}>
              <td className={CELL}><SiteLink url={r.url} /></td>
              <td className={CELL}>{r.lead ? <Who name={r.lead.name} email={r.lead.email} /> : <span className={MUTED}>No email left</span>}</td>
              <td className={CELL}>{r.hasReport ? <ReportLink id={r.id} /> : <span className={TONE[status.tone]}>{status.label}</span>}</td>
              <td className={`${CELL} ${MUTED} lg:whitespace-nowrap`}>{WHEN.format(r.createdAt)}</td>
            </tr>
          )
        })}
      </Section>

      <Section list="questions" title="Ask box questions" empty="Nobody has used the ask box yet." rows={questions.length} total={counts.questions} pages={pages} head={['Question', 'When']}>
        {questions.map(q => (
          <tr key={q.id} className={ROW}>
            <td className={`${CELL} text-[#e8e8f0] whitespace-pre-wrap break-words`}>{q.question}</td>
            <td className={`${CELL} ${MUTED} lg:whitespace-nowrap`}>{WHEN.format(q.createdAt)}</td>
          </tr>
        ))}
      </Section>
    </div>
  )
}

function Section({ list, title, empty, rows, total, pages, head, children }: { list: ListKey; title: string; empty: string; rows: number; total: number; pages: Pages; head: string[]; children: React.ReactNode }) {
  const page = pages[list]
  const last = pageCount(total)
  const step = 'inline-flex min-h-11 items-center rounded-lg bg-[#1e1e2e] px-4 text-sm font-semibold text-[#e8e8f0] hover:bg-[#252535] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff]'

  return (
    <section id={list} className="mb-10 scroll-mt-4">
      <h2 className="text-sm font-semibold text-[#e8e8f0] mb-3">{title}</h2>
      <div className="bg-[#16161f] border border-[#1e1e2e] rounded-2xl overflow-hidden">
        <table className="block w-full lg:table">
          <thead className="hidden lg:table-header-group">
            <tr className="border-b border-[#1e1e2e]">
              {head.map(h => <th key={h} className={TH}>{h}</th>)}
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {rows === 0 && (
              <tr className="block lg:table-row">
                <td colSpan={head.length} className={`block lg:table-cell text-center px-4 py-12 ${MUTED} text-sm`}>{empty}</td>
              </tr>
            )}
            {children}
          </tbody>
        </table>
      </div>
      {last > 1 && (
        <nav aria-label={`${title}, pages`} className="mt-3 flex flex-wrap items-center gap-3">
          {page > 1 && <Link href={pageHref(pages, list, page - 1)} className={step}>Newer</Link>}
          {page < last && <Link href={pageHref(pages, list, page + 1)} className={step}>Older</Link>}
          <p className={`text-sm ${MUTED}`}>Page {page} of {last}, {total} in all</p>
        </nav>
      )}
    </section>
  )
}

function Who({ name, email }: { name: string | null; email: string | null }) {
  return (
    <>
      {name && <p className="font-medium text-[#e8e8f0] break-words">{name}</p>}
      {email ? <a href={`mailto:${email}`} className={LINK}>{email}</a> : <span className={MUTED}>No email on record</span>}
    </>
  )
}

function ReportLink({ id }: { id: string }) {
  return <Link href={`/dashboard/leads/${id}`} className="text-[#8b85ff] hover:underline whitespace-nowrap">View report</Link>
}

function SiteLink({ url }: { url: string }) {
  if (!/^https?:\/\//.test(url)) return <span className="text-[#e8e8f0] break-all">{url}</span>
  return <a href={url} target="_blank" rel="noopener noreferrer" className={LINK}>{url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="bg-[#16161f] border border-[#1e1e2e] rounded-xl px-5 py-3 text-center min-w-[96px]">
      <p className="text-2xl font-bold" style={{ color: tone }}>{value}</p>
      <p className={`text-xs ${MUTED} mt-0.5`}>{label}</p>
    </div>
  )
}
