export const dynamic = 'force-dynamic'
import Link from 'next/link'
import { listEditablePages } from '@/lib/services/page-content'
import type { PageListRow } from '@/types/page-editor'

const WHEN = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

// Same panel colours as Leads: #c8c8d8 and #8b85ff are the lightest that read at 4.5 to 1 here.
const MUTED = 'text-[#c8c8d8]'
const STATUS: Record<PageListRow['status'], { label: string; tone: string }> = {
  code: { label: 'Live from code', tone: MUTED },
  published: { label: 'Published', tone: 'text-[#3ecf8e]' },
  draft: { label: 'Draft waiting', tone: 'text-[#d9b87a]' },
}

// Below lg a row is a stacked block, so nothing is cut off on a phone. From lg up it is a table row.
const ROW = 'block px-4 py-4 lg:table-row lg:p-0 border-b border-[#1e1e2e] last:border-0 hover:bg-[#1a1a24] transition-colors'
const CELL = 'block py-0.5 text-sm lg:table-cell lg:px-6 lg:py-4 lg:align-top'
const TH = `text-left px-6 py-4 text-xs font-medium ${MUTED} uppercase tracking-wider`
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff]'

export default async function PagesPage() {
  const pages = await listEditablePages()

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#e8e8f0]">Pages</h1>
        <p className={`${MUTED} text-sm mt-1`}>The landing pages you can edit. Visitors see the published version, or the version in code until one is published. Times are New York.</p>
      </div>

      <div className="bg-[#16161f] border border-[#1e1e2e] rounded-2xl overflow-hidden">
        <table className="block w-full lg:table">
          <thead className="hidden lg:table-header-group">
            <tr className="border-b border-[#1e1e2e]">
              <th className={TH}>Page</th>
              <th className={TH}>Status</th>
              <th className={TH}>Last change</th>
              <th className={TH}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {pages.map(page => {
              const status = STATUS[page.status]
              return (
                <tr key={page.path} className={ROW}>
                  <td className={CELL}>
                    <p className="font-medium text-[#e8e8f0]">{page.crumb}</p>
                    <p className={`${MUTED} break-all`}>{page.path}</p>
                  </td>
                  <td className={`${CELL} ${status.tone}`}>{status.label}</td>
                  <td className={`${CELL} ${MUTED}`}>
                    {page.draftSavedAt && <p>Draft saved {WHEN.format(new Date(page.draftSavedAt))}</p>}
                    {page.publishedAt && <p>Published {WHEN.format(new Date(page.publishedAt))}</p>}
                    {!page.draftSavedAt && !page.publishedAt && <p>Not edited yet</p>}
                  </td>
                  <td className={`${CELL} lg:whitespace-nowrap`}>
                    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 lg:mt-0">
                      <Link
                        href={`/edit/${page.path.replace(/^\/+/, '')}`}
                        className={`inline-flex min-h-11 items-center rounded-lg bg-[#1e1e2e] px-4 text-sm font-semibold text-[#e8e8f0] hover:bg-[#252535] transition-colors ${FOCUS}`}
                      >
                        Edit<span className="sr-only"> {page.crumb}</span>
                      </Link>
                      <a href={page.path} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center text-sm font-medium text-[#8b85ff] underline-offset-4 hover:underline ${FOCUS}`}>
                        View<span className="sr-only"> {page.crumb} (opens in a new tab)</span>
                      </a>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
