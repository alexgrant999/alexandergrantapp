'use client'
import Link from 'next/link'
import type { AdsVisitorRow, AdsVisitors } from '@/types/ads'
import { bareUrl, onePlace, when, whole } from './format'
import { adsHref, type AdsNav } from './params'
import { SortHead, sortRows, useSort, type SortValue } from './sort'
import { EmptyPanel, LABEL, LINK, MUTED, PANEL, ROW, STICKY, TD, TD_NUM, TEXT, TONE, TablePanel } from './ui'

// The name column stays put at every width, narrower on a phone so the figures still have room beside it.
const NAME = `${STICKY} bg-[#16161f] shadow-[1px_0_0_#1e1e2e]`

type SortKey = 'keyword' | 'search' | 'page' | 'visits' | 'engaged' | 'time' | 'pages' | 'reached' | 'booked'

const VALUES: Record<SortKey, (row: AdsVisitorRow) => SortValue> = {
  keyword: row => row.keyword,
  search: row => row.searchTerm,
  page: row => bareUrl(row.landingPage),
  visits: row => row.sessions,
  engaged: row => row.engagedSessions,
  time: row => row.avgEngagementSeconds,
  pages: row => row.pagesPerSession,
  reached: row => row.reachedBooking,
  booked: row => row.booked,
}

function duration(seconds: number): string {
  const total = Math.round(seconds)
  if (total < 60) return `${total} sec`
  return `${Math.floor(total / 60)} min ${total % 60} sec`
}

const COVERS: Record<AdsVisitors['covers'], string> = {
  account: 'every visit to the site that began with an ad from this account',
  campaign: 'only visits that began with an ad from the campaign you picked',
  adGroup: 'only visits that began with an ad from the ad group you picked',
}

const isWeb = (url: string | null): url is string => url !== null && /^https:\/\//.test(url)

export function VisitorsView({ visitors, nav }: { visitors: AdsVisitors; nav: AdsNav }) {
  const { rows, nextPages, clarity, notes } = visitors
  const { sort, toggle } = useSort<SortKey>({ key: 'visits', dir: 'desc' })
  const narrowed = Boolean(nav.scope?.campaignId || nav.scope?.adGroupId)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        {narrowed && visitors.covers === 'account' ? (
          <p className={`w-fit max-w-prose rounded-xl border border-[#d9b87a] px-4 py-3 text-sm ${TONE.waiting}`}>
            <strong className="font-semibold">These figures cover the whole account,</strong> every visit that began with an ad. Analytics cannot separate out the campaign or ad group you picked.
          </p>
        ) : (
          <p className={`max-w-prose text-sm ${TEXT}`}>
            <strong className="font-semibold">These figures cover {COVERS[visitors.covers]}.</strong>
          </p>
        )}
        <p className={`text-sm ${MUTED}`}>Read from Google Analytics {when(visitors.fetchedAt)}, New York time.</p>
      </div>

      {rows.length === 0 ? (
        <EmptyPanel title="No paid visits to show">
          Analytics has no visits from ads in this range. That is normal when few people clicked, and visits can take a day to appear.
          {nav.range !== '30d' && nav.range !== 'all' && (
            <Link href={adsHref({ ...nav, range: '30d', tab: 'visitors' })} className={`mt-2 flex min-h-11 w-fit items-center ${LINK}`}>See the last 30 days</Link>
          )}
        </EmptyPanel>
      ) : (
        <TablePanel label="What paid visitors did, by keyword and landing page">
          <thead>
            <tr className="border-b border-[#1e1e2e]">
              <SortHead label="Keyword" sortKey="keyword" sort={sort} onSort={toggle} className={NAME} />
              <SortHead label="What they searched" sortKey="search" sort={sort} onSort={toggle} />
              <SortHead label="Landing page" sortKey="page" sort={sort} onSort={toggle} />
              <SortHead label="Visits" sortKey="visits" sort={sort} onSort={toggle} numeric />
              <SortHead label="Engaged visits" sortKey="engaged" sort={sort} onSort={toggle} numeric />
              <SortHead label="Average time" sortKey="time" sort={sort} onSort={toggle} numeric />
              <SortHead label="Pages per visit" sortKey="pages" sort={sort} onSort={toggle} numeric />
              <SortHead label="Reached booking page" sortKey="reached" sort={sort} onSort={toggle} numeric />
              <SortHead label="Booked a call" sortKey="booked" sort={sort} onSort={toggle} numeric />
            </tr>
          </thead>
          <tbody>
            {sortRows(rows, sort, VALUES).map((row, i) => (
              <tr key={`${i}:${row.keyword}:${row.searchTerm}:${row.landingPage}`} className={ROW}>
                <th scope="row" className={`${TD} ${NAME} min-w-[9.5rem] max-w-[11rem] break-words text-left font-normal md:min-w-[12rem] md:max-w-[18rem]`}>
                  <span className={`block ${row.keyword === null ? MUTED : `font-medium ${TEXT}`}`}>{row.keyword ?? 'Not tagged'}</span>
                  {row.adGroupName && <span className={`block ${MUTED}`}>{row.adGroupName}</span>}
                </th>
                <td className={`${TD} max-w-[16rem] break-words ${row.searchTerm === null ? MUTED : TEXT}`}>{row.searchTerm ?? 'Not shared'}</td>
                <td className={`${TD} min-w-[12rem] max-w-[20rem] [overflow-wrap:anywhere] ${TEXT}`}>{bareUrl(row.landingPage)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.sessions)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.engagedSessions)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{duration(row.avgEngagementSeconds)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{row.pagesPerSession === null ? '-' : onePlace(row.pagesPerSession)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.reachedBooking)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.booked)}</td>
              </tr>
            ))}
          </tbody>
        </TablePanel>
      )}

      {rows.length > 0 && (
        <p className={`-mt-3 max-w-prose text-sm ${MUTED}`}>
          An engaged visit is one Analytics counts as more than a glance: it lasted over 10 seconds, opened a second page, or did something Analytics is set up to count, such as a booking.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 @4xl:grid-cols-2">
        <section className={`${PANEL} min-w-0 px-6 py-5`}>
          <h3 className={`text-sm font-semibold ${TEXT}`}>Other pages visited</h3>
          {nextPages.length === 0 ? (
            <p className={`mt-2 text-sm ${MUTED}`}>Nobody opened another page after the one they landed on in this range.</p>
          ) : (
            <>
              <p className={`mt-1 text-sm ${MUTED}`}>Pages opened during visits that began with an ad, most visits first. The order people opened them in is not recorded.</p>
              <ul className="mt-2">
                {nextPages.map(page => (
                  <li key={page.path} className="flex items-baseline justify-between gap-4 border-b border-[#1e1e2e] py-2.5 last:border-0 last:pb-0">
                    <span className={`break-all text-sm ${TEXT}`}>{page.path}</span>
                    <span className={`whitespace-nowrap text-sm tabular-nums ${MUTED}`}>{whole(page.sessions)} {page.sessions === 1 ? 'visit' : 'visits'}</span>
                  </li>
                ))}
              </ul>
            </>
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
            <>
              <a href={clarity.recordingsUrl} target="_blank" rel="noopener noreferrer" className={`mt-1 inline-flex min-h-11 items-center text-sm ${LINK}`}>
                Open Clarity recordings
                <span className="sr-only"> (opens Clarity in a new tab)</span>
              </a>
              <p className={`text-sm ${MUTED}`}>Clarity opens on every recording. To see only visits from ads, filter there by source google and medium cpc.</p>
            </>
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
