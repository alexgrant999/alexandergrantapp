'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { AdsSearchTermRow } from '@/types/ads'
import { money, onePlace, whole } from './format'
import { EditButton } from './EditFlow'
import { adsHref, type AdsNav } from './params'
import { SortHead, sortRows, useSort, type SortValue } from './sort'
import { EmptyPanel, FIELD, FOCUS, LINK, MUTED, NAME_LINK, PANEL, ROW, STICKY, TD, TD_NUM, TEXT, TH, TONE, TablePanel } from './ui'

type Show = 'ALL' | AdsSearchTermRow['state']
type SortKey = 'term' | 'matched' | 'adGroup' | 'state' | 'clicks' | 'cost' | 'conversions' | 'conversionValue'

const STATE_WORD: Record<AdsSearchTermRow['state'], string> = { ADDED: 'Keyword', EXCLUDED: 'Excluded', NONE: 'Neither' }
const STATE_TONE: Record<AdsSearchTermRow['state'], string> = { ADDED: TONE.good, EXCLUDED: TONE.waiting, NONE: MUTED }

// The name column stays put at every width, narrower on a phone so the figures still have room beside it.
const NAME = `${STICKY} bg-[#16161f] shadow-[1px_0_0_#1e1e2e]`
// A name that opens its campaign or ad group, as in the Campaigns table, but 44px tall in its own right for cells where two sit together.
// From md up the Change column stays at the right edge, as in the Keywords table, so it is in reach when the figures scroll.
const PINNED_RIGHT = 'md:sticky md:right-0 md:z-10 bg-[#16161f] md:shadow-[-1px_0_0_#1e1e2e]'
const TALL_LINK = `inline-flex min-h-11 items-center after:hidden ${NAME_LINK}`

const VALUES: Record<SortKey, (row: AdsSearchTermRow) => SortValue> = {
  term: row => row.term,
  matched: row => row.matchedKeyword,
  adGroup: row => row.adGroupName || row.campaignName,
  state: row => STATE_WORD[row.state],
  clicks: row => row.metrics.clicks,
  cost: row => row.metrics.cost,
  conversions: row => row.metrics.conversions,
  conversionValue: row => row.metrics.conversionValue,
}

/** campaignIdByAdGroup names the campaign of each ad group that can take keywords. A row whose ad group is not in it (Performance Max, YouTube) gets no buttons. */
export function SearchTermsTable({ terms, currency, campaignIdByAdGroup, nav }: { terms: AdsSearchTermRow[]; currency: string; campaignIdByAdGroup: Record<string, string>; nav: AdsNav }) {
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<Show>('ALL')
  const { sort, toggle } = useSort<SortKey>({ key: 'clicks', dir: 'desc' })

  if (terms.length === 0) {
    return (
      <EmptyPanel title="No searches to show">
        Nobody clicked through from a search in this range, or Google held the searches back because too few people made them. Both are normal on a quiet day.
        {nav.range !== '30d' && nav.range !== 'all' && (
          <Link href={adsHref({ ...nav, range: '30d', tab: 'search-terms' })} className={`mt-2 flex min-h-11 w-fit items-center ${LINK}`}>See the last 30 days</Link>
        )}
      </EmptyPanel>
    )
  }

  const needle = query.trim().toLowerCase()
  const rows = sortRows(
    terms
      .filter(row => show === 'ALL' || row.state === show)
      .filter(row => !needle || [row.term, row.matchedKeyword ?? '', row.adGroupName, row.campaignName].some(text => text.toLowerCase().includes(needle))),
    sort,
    VALUES,
  )
  const unreported = terms.some(row => row.matchedKeyword === null)

  const actions = (row: AdsSearchTermRow) => {
    const campaignId = campaignIdByAdGroup[row.adGroupId]
    if (!campaignId) return null
    const about = <span className="sr-only">: {row.term}</span>
    return (
      <>
        {row.state !== 'ADDED' && (
          <EditButton intent={{ kind: 'addKeyword', adGroupId: row.adGroupId, adGroupName: row.adGroupName, text: row.term, matchType: 'EXACT' }}>
            Add as keyword{about}
          </EditButton>
        )}
        {row.state !== 'EXCLUDED' && (
          <EditButton intent={{ kind: 'addNegative', adGroupId: row.adGroupId, adGroupName: row.adGroupName, campaignId, campaignName: row.campaignName, text: row.term }}>
            Exclude{about}
          </EditButton>
        )}
      </>
    )
  }

  // Performance Max rows carry no ad group, and no campaign id either, so their names stay plain text.
  const where = (row: AdsSearchTermRow) => {
    const campaignId = campaignIdByAdGroup[row.adGroupId]
    return (
      <span className="flex flex-wrap items-center gap-x-3">
        {row.adGroupId && row.adGroupName && (
          <Link href={adsHref({ ...nav, tab: 'search-terms', scope: { adGroupId: row.adGroupId } })} className={`${TALL_LINK} ${TEXT}`}>{row.adGroupName}</Link>
        )}
        {campaignId ? (
          <Link href={adsHref({ ...nav, tab: 'search-terms', scope: { campaignId } })} className={`${TALL_LINK} ${MUTED}`}>{row.campaignName}</Link>
        ) : (
          <span className={`inline-flex min-h-11 items-center ${MUTED}`}>{row.campaignName}</span>
        )}
      </span>
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5 sm:max-w-sm">
          <span className={`text-sm font-medium ${TEXT}`}>Filter by search, keyword or ad group</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} autoComplete="off" className={FIELD} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={`text-sm font-medium ${TEXT}`}>Keyword status</span>
          <select value={show} onChange={event => setShow(event.target.value as Show)} className={`${FIELD} cursor-pointer pr-8`}>
            <option value="ALL">Every search</option>
            <option value="NONE">Neither added nor excluded</option>
            <option value="ADDED">Keyword</option>
            <option value="EXCLUDED">Excluded</option>
          </select>
        </label>
        <p className={`min-h-11 content-center text-sm ${MUTED}`} aria-live="polite">
          {rows.length === terms.length ? `${whole(terms.length)} searches` : `${whole(rows.length)} of ${whole(terms.length)} searches`}
          {terms.filter(row => row.adGroupId !== '').length >= 200 ? ', counting only the 200 Search ones with the most clicks' : ''}
        </p>
      </div>

      {rows.length === 0 ? (
        <div className={`${PANEL} px-6 py-12`}>
          <p className={`text-sm font-semibold ${TEXT}`}>Nothing matches those filters</p>
          <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>None of the {whole(terms.length)} searches in this range fit what is typed in the box and chosen under Keyword status.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setShow('ALL')
            }}
            className={`mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-[#1e1e2e] px-4 text-sm font-semibold transition-colors hover:bg-[#252535] ${TEXT} ${FOCUS}`}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <TablePanel label="What people searched before clicking an ad">
          <thead>
            <tr className="border-b border-[#1e1e2e]">
              <SortHead label="What they searched" sortKey="term" sort={sort} onSort={toggle} className={NAME} />
              <SortHead label="Keyword it matched" sortKey="matched" sort={sort} onSort={toggle} />
              <SortHead label="Ad group" sortKey="adGroup" sort={sort} onSort={toggle} />
              <SortHead label="Keyword status" sortKey="state" sort={sort} onSort={toggle} />
              <SortHead label="Cost" sortKey="cost" sort={sort} onSort={toggle} numeric />
              <SortHead label="Clicks" sortKey="clicks" sort={sort} onSort={toggle} numeric />
              <SortHead label="Conversions" sortKey="conversions" sort={sort} onSort={toggle} numeric />
              <SortHead label="Conversion value" sortKey="conversionValue" sort={sort} onSort={toggle} numeric />
              <th scope="col" className={`${TH} ${PINNED_RIGHT}`}>Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={`${row.campaignName}:${row.adGroupId}:${row.term}:${row.matchedKeyword ?? ''}`} className={`${ROW} group transition-colors hover:bg-[#1a1a24]`}>
                <th scope="row" className={`${TD} ${NAME} min-w-[9.5rem] max-w-[11rem] break-words text-left font-medium transition-colors group-hover:bg-[#1a1a24] md:min-w-[11rem] md:max-w-[22rem] ${TEXT}`}>{row.term}</th>
                <td className={`${TD} max-w-[16rem] break-words ${row.matchedKeyword === null ? MUTED : TEXT}`}>{row.matchedKeyword ?? 'Not reported'}</td>
                <td className="min-w-[9rem] max-w-[15rem] px-3 py-0 align-top text-sm">{where(row)}</td>
                <td className={`${TD} whitespace-nowrap ${STATE_TONE[row.state]}`}>{STATE_WORD[row.state]}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{money(row.metrics.cost, currency)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.metrics.clicks)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{onePlace(row.metrics.conversions)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{money(row.metrics.conversionValue, currency)}</td>
                <td className={`px-1 py-0 align-top whitespace-nowrap transition-colors group-hover:bg-[#1a1a24] ${PINNED_RIGHT}`}><span className="flex flex-col items-start">{actions(row)}</span></td>
              </tr>
            ))}
          </tbody>
        </TablePanel>
      )}

      <p className={`mt-3 max-w-prose text-sm ${MUTED}`}>
        Google only lists a search once enough people have made it, so the clicks and cost here can add up to less than the totals on Summary.
      </p>

      {unreported && (
        <p className={`mt-3 max-w-prose text-sm ${MUTED}`}>
          Not reported means Google does not say which keyword matched. That is normal for Performance Max, which has no keywords. Searches from campaigns without keywords cannot be added or excluded here.
        </p>
      )}
    </div>
  )
}
