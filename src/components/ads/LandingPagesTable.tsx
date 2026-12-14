import Link from 'next/link'
import type { AdsLandingPageRow } from '@/types/ads'
import { EditButton } from './EditFlow'
import { bareUrl } from './format'
import { EmptyPanel, FIRST, LINK, MUTED, MetricCells, MetricHeads, ROW, TD, TEXT, TH, TablePanel } from './ui'

export function LandingPagesTable({ pages, currency }: { pages: AdsLandingPageRow[]; currency: string }) {
  if (pages.length === 0) {
    return (
      <EmptyPanel title="No landing pages to show">
        No ad sent anyone to a page in this range. Pages appear here as soon as an ad pointing at them is shown.
      </EmptyPanel>
    )
  }

  const anyEditable = pages.some(page => page.editUrl?.startsWith('/edit/'))

  return (
    <>
      <TablePanel label="Pages the ads send people to">
        <thead>
          <tr className="border-b border-[#1e1e2e]">
            <th scope="col" className={`${TH} ${FIRST} bg-[#16161f]`}>Page</th>
            <th scope="col" className={TH}>Ads pointing here</th>
            {anyEditable && <th scope="col" className={TH}>Page editor</th>}
            <MetricHeads />
          </tr>
        </thead>
        <tbody>
          {pages.map(page => (
            <tr key={page.url} className={ROW}>
              <th scope="row" className={`px-3 py-0 align-middle text-sm ${FIRST} min-w-[16rem] max-w-[28rem] bg-[#16161f] text-left font-normal`}>
                {/^https?:\/\//.test(page.url) ? (
                  <a href={page.url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center break-all ${LINK}`}>
                    {bareUrl(page.url)}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span className={`inline-flex min-h-11 items-center break-all ${TEXT}`}>{page.url}</span>
                )}
              </th>
              <td className={`${TD} min-w-[13rem]`}>
                {page.ads.length === 0 ? (
                  <span className={MUTED}>None listed</span>
                ) : (
                  <ul>
                    {page.ads.map(ad => (
                      <li key={ad.id} className={`flex min-h-11 flex-wrap items-center gap-x-2 ${TEXT}`}>
                        <span>Ad in {ad.adGroupName}</span>
                        {ad.urlEditable && (
                          <EditButton intent={{ kind: 'setAdFinalUrl', adGroupId: ad.adGroupId, adId: ad.id, adGroupName: ad.adGroupName, finalUrl: page.url }}>
                            Change landing page<span className="sr-only"> for the ad in {ad.adGroupName}</span>
                          </EditButton>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              {anyEditable && (
                <td className="px-3 py-0 align-middle text-sm whitespace-nowrap">
                  {page.editUrl?.startsWith('/edit/') && (
                    <Link href={page.editUrl} className={`inline-flex min-h-11 items-center ${LINK}`}>
                      Edit this page<span className="sr-only">, {bareUrl(page.url)}</span>
                    </Link>
                  )}
                </td>
              )}
              <MetricCells metrics={page.metrics} currency={currency} />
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
