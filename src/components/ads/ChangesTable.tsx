'use client'
import Link from 'next/link'
import type { AdsChangeRow } from '@/types/ads'
import { when } from './format'
import { adsHref, type AdsNav } from './params'
import { SortHead, sortRows, useSort, type SortValue } from './sort'
import { LINK, MUTED, PANEL, ROW, STICKY, TD, TEXT, TablePanel } from './ui'

// The time column stays put at every width while the rest scrolls under it.
const NAME = `${STICKY} bg-[#16161f] shadow-[1px_0_0_#1e1e2e]`

type SortKey = 'at' | 'who' | 'what' | 'where' | 'detail'

const VALUES: Record<SortKey, (row: AdsChangeRow) => SortValue> = {
  at: row => {
    const time = Date.parse(row.at)
    return Number.isNaN(time) ? null : time
  },
  who: row => row.who,
  what: row => row.what,
  where: row => row.where,
  detail: row => row.detail,
}

export function ChangesTable({ changes, nav }: { changes: AdsChangeRow[]; nav: AdsNav }) {
  const { sort, toggle } = useSort<SortKey>({ key: 'at', dir: 'desc' })
  const narrowed = Boolean(nav.scope?.campaignId || nav.scope?.adGroupId)

  return (
    <>
      <h3 className={`text-base font-semibold ${TEXT}`}>Latest 100 changes, last 14 days</h3>
      <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>
        The date range chosen on the other reports does not apply here. Anything older, or past the first 100, is in Google Ads itself.
        {narrowed && ' Only changes that Google records against the campaign or ad group you picked are listed.'}
      </p>
      {narrowed && (
        <Link href={adsHref({ ...nav, tab: 'changes', scope: null })} className={`inline-flex min-h-11 items-center text-sm ${LINK}`}>See changes across the whole account</Link>
      )}

      {changes.length === 0 ? (
        <div className={`${PANEL} mt-4 px-6 py-12`}>
          <p className={`text-sm font-semibold ${TEXT}`}>No changes to show</p>
          <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>
            {narrowed
              ? 'Google has no record of a change to this selection in the last 14 days.'
              : 'Google has no record of anything being changed in this account in the last 14 days. Changes made here or in Google Ads itself appear in this list.'}
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <TablePanel label="Latest 100 changes, last 14 days. Times are New York.">
            <thead>
              <tr className="border-b border-[#1e1e2e]">
                <SortHead label="When (New York)" sortKey="at" sort={sort} onSort={toggle} className={NAME} />
                <SortHead label="Who" sortKey="who" sort={sort} onSort={toggle} />
                <SortHead label="What" sortKey="what" sort={sort} onSort={toggle} />
                <SortHead label="Where" sortKey="where" sort={sort} onSort={toggle} />
                <SortHead label="Detail" sortKey="detail" sort={sort} onSort={toggle} />
              </tr>
            </thead>
            <tbody>
              {sortRows(changes, sort, VALUES).map((change, i) => (
                <tr key={`${i}:${change.at}:${change.what}`} className={ROW}>
                  <th scope="row" className={`${TD} ${NAME} whitespace-nowrap text-left font-normal ${MUTED}`}>{when(change.at)}</th>
                  <td className={`${TD} break-all ${change.who === 'Google' ? MUTED : TEXT}`}>{change.who}</td>
                  <td className={`${TD} min-w-[9rem] font-medium ${TEXT}`}>{change.what}</td>
                  <td className={`${TD} min-w-[12rem] ${TEXT}`}>{change.where}</td>
                  <td className={`${TD} min-w-[14rem] max-w-[28rem] break-words ${MUTED}`}>{change.detail ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </TablePanel>
        </div>
      )}
    </>
  )
}
