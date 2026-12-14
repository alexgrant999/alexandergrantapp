'use client'
import Link from 'next/link'
import type { AdsLandingPageRow } from '@/types/ads'
import { EditButton } from './EditFlow'
import { bareUrl } from './format'
import { adsHref, type AdsNav } from './params'
import { SortHead, sortRows, useSort, type SortValue } from './sort'
import { EmptyPanel, LINK, METRIC_COLUMNS, MUTED, MetricCells, NAME_LINK, ROW, STICKY, TEXT, TablePanel, metricSort, type MetricKey } from './ui'

// The name column stays put at every width, narrower on a phone so the figures still have room beside it.
const NAME = `${STICKY} bg-[#16161f] shadow-[1px_0_0_#1e1e2e]`

type SortKey = 'page' | 'ads' | 'editor' | MetricKey

const editable = (page: AdsLandingPageRow) => page.editUrl?.startsWith('/edit/') ?? false

const VALUES: Record<SortKey, (row: AdsLandingPageRow) => SortValue> = {
  ...metricSort,
  page: row => bareUrl(row.url),
  ads: row => row.ads.length,
  // Pages the editor can open come first either way, since empty cells always sort last.
  editor: row => (editable(row) ? 'Edit this page' : null),
}

export function LandingPagesTable({ pages, currency, nav }: { pages: AdsLandingPageRow[]; currency: string; nav: AdsNav }) {
  const { sort, toggle } = useSort<SortKey>({ key: 'cost', dir: 'desc' })

  if (pages.length === 0) {
    return (
      <EmptyPanel title="No landing pages to show">
        No ad sent anyone to a page in this range. Pages appear here as soon as an ad pointing at them is shown.
        {nav.range !== '30d' && nav.range !== 'all' && (
          <Link href={adsHref({ ...nav, range: '30d', tab: 'pages' })} className={`mt-2 flex min-h-11 w-fit items-center ${LINK}`}>See the last 30 days</Link>
        )}
      </EmptyPanel>
    )
  }

  const anyEditable = pages.some(editable)

  return (
    <>
      <TablePanel label="Pages the ads send people to">
        <thead>
          <tr className="border-b border-[#1e1e2e]">
            <SortHead label="Page" sortKey="page" sort={sort} onSort={toggle} className={NAME} />
            {METRIC_COLUMNS.map(column => <SortHead key={column.key} label={column.label} sortKey={column.key} sort={sort} onSort={toggle} numeric />)}
            <SortHead label="Ads pointing here" sortKey="ads" sort={sort} onSort={toggle} />
            {anyEditable && <SortHead label="Page editor" sortKey="editor" sort={sort} onSort={toggle} />}
          </tr>
        </thead>
        <tbody>
          {sortRows(pages, sort, VALUES).map(page => (
            <tr key={page.url} className={ROW}>
              <th scope="row" className={`px-3 py-0 align-top text-sm ${NAME} min-w-[9.5rem] max-w-[11rem] text-left font-normal md:min-w-[16rem] md:max-w-[28rem]`}>
                {/^https?:\/\//.test(page.url) ? (
                  <a href={page.url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center break-all ${LINK}`}>
                    {bareUrl(page.url)}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span className={`inline-flex min-h-11 items-center break-all ${TEXT}`}>{page.url}</span>
                )}
              </th>
              <MetricCells metrics={page.metrics} currency={currency} />
              <td className="min-w-[13rem] px-3 py-0 align-top text-sm">
                {page.ads.length === 0 ? (
                  <span className={`inline-flex min-h-11 items-center ${MUTED}`}>None listed</span>
                ) : (
                  <ul>
                    {page.ads.map(ad => (
                      <li key={ad.id} className={`flex min-h-11 flex-wrap items-center gap-x-2 ${TEXT}`}>
                        <span>
                          Ad in{' '}
                          <Link href={adsHref({ ...nav, tab: 'pages', scope: { adGroupId: ad.adGroupId } })} className={`inline-flex min-h-11 items-center after:hidden ${NAME_LINK}`}>{ad.adGroupName}</Link>
                        </span>
                        {ad.urlEditable && (
                          // The ad's own address, tracking tags included, so saving it back does not strip them.
                          <EditButton intent={{ kind: 'setAdFinalUrl', adGroupId: ad.adGroupId, adId: ad.id, adGroupName: ad.adGroupName, finalUrl: ad.finalUrl ?? page.url }}>
                            Change landing page<span className="sr-only"> for the ad in {ad.adGroupName}</span>
                          </EditButton>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              {anyEditable && (
                <td className="px-3 py-0 align-top text-sm whitespace-nowrap">
                  {editable(page) && page.editUrl && (
                    <Link href={page.editUrl} className={`inline-flex min-h-11 items-center ${LINK}`}>
                      Edit this page<span className="sr-only">, {bareUrl(page.url)}</span>
                    </Link>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </TablePanel>
      <p className={`mt-3 max-w-prose text-sm ${MUTED}`}>
        Times shown can add up to more than the account total above. An ad that shows with extra links under it (sitelinks) counts once for every page those links point to.
      </p>
    </>
  )
}
