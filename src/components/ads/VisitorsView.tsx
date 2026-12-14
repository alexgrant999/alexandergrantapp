import type { AdsVisitors } from '@/types/ads'
import { bareUrl, onePlace, when, whole } from './format'
import { EmptyPanel, FIRST, LABEL, LINK, MUTED, PANEL, ROW, TD, TD_NUM, TEXT, TH, TH_NUM, TablePanel } from './ui'

function duration(seconds: number): string {
  const total = Math.round(seconds)
  if (total < 60) return `${total} sec`
  return `${Math.floor(total / 60)} min ${total % 60} sec`
}

function External({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center whitespace-nowrap text-sm ${LINK}`}>
      {children}
      <span className="sr-only"> (opens Clarity in a new tab)</span>
    </a>
  )
}

const isWeb = (url: string | null): url is string => url !== null && /^https:\/\//.test(url)

export function VisitorsView({ visitors }: { visitors: AdsVisitors }) {
  const { rows, nextPages, clarity, notes } = visitors

  return (
    <div className="flex flex-col gap-6">
      <p className={`text-sm ${MUTED}`}>What people did on the site after clicking an ad. Read from Google Analytics {when(visitors.fetchedAt)}, New York time.</p>

      {rows.length === 0 ? (
        <EmptyPanel title="No paid visits to show">
          Analytics has no visits from ads in this range. That is normal when few people clicked, and visits can take a day to appear.
        </EmptyPanel>
      ) : (
        <TablePanel label="What paid visitors did, by keyword and landing page">
          <thead>
            <tr className="border-b border-[#1e1e2e]">
              <th scope="col" className={`${TH} ${FIRST} bg-[#16161f]`}>Keyword</th>
              <th scope="col" className={TH}>What they searched</th>
              <th scope="col" className={TH}>Landing page</th>
              <th scope="col" className={TH_NUM}>Visits</th>
              <th scope="col" className={TH_NUM}>Stayed and looked</th>
              <th scope="col" className={TH_NUM}>Average time</th>
              <th scope="col" className={TH_NUM}>Pages per visit</th>
              <th scope="col" className={TH_NUM}>Reached booking page</th>
              <th scope="col" className={TH_NUM}>Booked a call</th>
              <th scope="col" className={TH}>Recordings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={`${i}:${row.keyword}:${row.searchTerm}:${row.landingPage}`} className={ROW}>
                <th scope="row" className={`${TD} ${FIRST} min-w-[12rem] max-w-[18rem] break-words bg-[#16161f] text-left font-normal`}>
                  <span className={`block ${row.keyword === null ? MUTED : `font-medium ${TEXT}`}`}>{row.keyword ?? 'Not tagged'}</span>
                  {row.adGroupName && <span className={`block ${MUTED}`}>{row.adGroupName}</span>}
                </th>
                <td className={`${TD} max-w-[16rem] break-words ${row.searchTerm === null ? MUTED : TEXT}`}>{row.searchTerm ?? 'Not shared'}</td>
                <td className={`${TD} min-w-[14rem] max-w-[20rem] [overflow-wrap:anywhere] ${TEXT}`}>{bareUrl(row.landingPage)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.sessions)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.engagedSessions)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{duration(row.avgEngagementSeconds)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{row.pagesPerSession === null ? '-' : onePlace(row.pagesPerSession)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.reachedBooking)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.booked)}</td>
                <td className="px-3 py-0 align-top">
                  {isWeb(row.recordingsUrl) && (
                    <External href={row.recordingsUrl}>
                      Watch recordings<span className="sr-only"> for {row.keyword ?? bareUrl(row.landingPage)}</span>
                    </External>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TablePanel>
      )}

      <div className="grid grid-cols-1 gap-6 @4xl:grid-cols-2">
        <section className={`${PANEL} min-w-0 px-6 py-5`}>
          <h3 className={`text-sm font-semibold ${TEXT}`}>Where they went next</h3>
          {nextPages.length === 0 ? (
            <p className={`mt-2 text-sm ${MUTED}`}>Nobody went past the page they landed on in this range.</p>
          ) : (
            <ol className="mt-2">
              {nextPages.map(page => (
                <li key={page.path} className="flex items-baseline justify-between gap-4 border-b border-[#1e1e2e] py-2.5 last:border-0 last:pb-0">
                  <span className={`break-all text-sm ${TEXT}`}>{page.path}</span>
                  <span className={`whitespace-nowrap text-sm tabular-nums ${MUTED}`}>{whole(page.sessions)} {page.sessions === 1 ? 'visit' : 'visits'}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className={`${PANEL} min-w-0 px-6 py-5`}>
          <h3 className={`text-sm font-semibold ${TEXT}`}>Recordings in Clarity</h3>
          {clarity.insights && clarity.insights.length > 0 && (
            <dl className="mt-2">
              {clarity.insights.map(insight => (
                <div key={insight.label} className="flex items-baseline justify-between gap-4 border-b border-[#1e1e2e] py-2.5">
                  <dt className={`text-sm ${MUTED}`}>{insight.label}</dt>
                  <dd className={`text-sm font-medium tabular-nums ${TEXT}`}>{insight.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {isWeb(clarity.recordingsUrl) ? (
            <div className="mt-1">
              <External href={clarity.recordingsUrl}>Watch all recordings of paid visits</External>
            </div>
          ) : (
            <p className={`mt-2 text-sm ${MUTED}`}>No Clarity project is connected for this account, so there are no recordings to watch.</p>
          )}
        </section>
      </div>

      {notes.length > 0 && (
        <div>
          <h3 className={LABEL}>Worth knowing</h3>
          <ul className={`mt-2 flex max-w-prose flex-col gap-1 text-sm ${MUTED}`}>
            {notes.map(note => <li key={note}>{note}</li>)}
          </ul>
        </div>
      )}
    </div>
  )
}
