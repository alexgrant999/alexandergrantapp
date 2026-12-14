'use client'
import { ArrowDown } from 'lucide-react'
import { useState } from 'react'
import type { AdsSearchTermRow } from '@/types/ads'
import { money, onePlace, whole } from './format'
import { EditButton } from './EditFlow'
import { EmptyPanel, FIELD, FIRST, FOCUS, LABEL, MUTED, ROW, TD, TD_NUM, TEXT, TH, TH_NUM, TONE, TablePanel } from './ui'

type Show = 'ALL' | AdsSearchTermRow['state']
type SortKey = 'clicks' | 'cost'

const STATE_WORD: Record<AdsSearchTermRow['state'], string> = { ADDED: 'Keyword', EXCLUDED: 'Excluded', NONE: 'No' }
const STATE_TONE: Record<AdsSearchTermRow['state'], string> = { ADDED: TONE.good, EXCLUDED: TONE.waiting, NONE: MUTED }

/** campaignIdByAdGroup names the campaign of each ad group that can take keywords. A row whose ad group is not in it (Performance Max, YouTube) gets no buttons. */
export function SearchTermsTable({ terms, currency, campaignIdByAdGroup }: { terms: AdsSearchTermRow[]; currency: string; campaignIdByAdGroup: Record<string, string> }) {
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<Show>('ALL')
  const [sort, setSort] = useState<SortKey>('clicks')

  if (terms.length === 0) {
    return (
      <EmptyPanel title="No searches to show">
        Nobody clicked through from a search in this range, or Google held the searches back because too few people made them. Both are normal on a quiet day, so try a longer range.
      </EmptyPanel>
    )
  }

  const needle = query.trim().toLowerCase()
  const rows = terms
    .filter(row => show === 'ALL' || row.state === show)
    .filter(row => !needle || [row.term, row.matchedKeyword ?? '', row.adGroupName, row.campaignName].some(text => text.toLowerCase().includes(needle)))
    .sort((a, b) => b.metrics[sort] - a.metrics[sort] || b.metrics.clicks - a.metrics.clicks)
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

  const sortHead = (key: SortKey, label: string) => (
    <th scope="col" aria-sort={sort === key ? 'descending' : undefined} className="px-0 py-0 text-right align-bottom">
      <button
        type="button"
        onClick={() => setSort(key)}
        aria-pressed={sort === key}
        className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 ${LABEL} ${FOCUS} ${sort === key ? 'text-[#e8e8f0]' : 'hover:text-[#e8e8f0]'}`}
      >
        {label}
        {sort === key ? <ArrowDown size={12} aria-hidden="true" /> : <span className="w-3" />}
        <span className="sr-only">{sort === key ? ', most first' : ', sort by this'}</span>
      </button>
    </th>
  )

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5 sm:max-w-sm">
          <span className={`text-sm font-medium ${TEXT}`}>Filter by search, keyword or ad group</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} autoComplete="off" className={FIELD} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={`text-sm font-medium ${TEXT}`}>Show</span>
          <select value={show} onChange={event => setShow(event.target.value as Show)} className={`${FIELD} cursor-pointer pr-8`}>
            <option value="ALL">Every search</option>
            <option value="NONE">Not in the account yet</option>
            <option value="ADDED">Already a keyword</option>
            <option value="EXCLUDED">Already excluded</option>
          </select>
        </label>
        <p className={`min-h-11 content-center text-sm ${MUTED}`} aria-live="polite">
          {rows.length === terms.length ? `${whole(terms.length)} searches` : `${whole(rows.length)} of ${whole(terms.length)} searches`}
          {terms.filter(row => row.adGroupId !== '').length >= 200 ? ', counting only the 200 Search ones with the most clicks' : ''}
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyPanel title="Nothing matches that filter">Clear the box or choose Every search to see them all again.</EmptyPanel>
      ) : (
        <TablePanel label="What people searched before clicking an ad">
          <thead>
            <tr className="border-b border-[#1e1e2e]">
              <th scope="col" className={`${TH} ${FIRST} bg-[#16161f]`}>What they searched</th>
              <th scope="col" className={TH}>Keyword it matched</th>
              <th scope="col" className={TH}>Ad group</th>
              <th scope="col" className={TH}>In the account</th>
              {sortHead('clicks', 'Clicks')}
              {sortHead('cost', 'Cost')}
              <th scope="col" className={TH_NUM}>Conversions</th>
              <th scope="col" className={TH_NUM}>Conversion value</th>
              <th scope="col" className={TH}>Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={`${row.campaignName}:${row.adGroupId}:${row.term}:${row.matchedKeyword ?? ''}`} className={`${ROW} group transition-colors hover:bg-[#1a1a24]`}>
                <th scope="row" className={`${TD} ${FIRST} min-w-[13rem] max-w-[22rem] break-words bg-[#16161f] text-left font-medium transition-colors group-hover:bg-[#1a1a24] ${TEXT}`}>{row.term}</th>
                <td className={`${TD} max-w-[16rem] break-words ${row.matchedKeyword === null ? MUTED : TEXT}`}>{row.matchedKeyword ?? 'Not reported'}</td>
                <td className={`${TD} min-w-[11rem]`}>
                  <span className={`block ${TEXT}`}>{row.adGroupName}</span>
                  <span className={`block ${MUTED}`}>{row.campaignName}</span>
                </td>
                <td className={`${TD} ${STATE_TONE[row.state]}`}>{STATE_WORD[row.state]}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{whole(row.metrics.clicks)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{money(row.metrics.cost, currency)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{onePlace(row.metrics.conversions)}</td>
                <td className={`${TD_NUM} ${TEXT}`}>{money(row.metrics.conversionValue, currency)}</td>
                <td className="px-1 py-0 align-top whitespace-nowrap">{actions(row)}</td>
              </tr>
            ))}
          </tbody>
        </TablePanel>
      )}

      <p className={`mt-3 max-w-prose text-sm ${MUTED}`}>
        Google only lists a search once enough people have made it, so the clicks and cost here can add up to less than the account totals above.
      </p>

      {unreported && (
        <p className={`mt-3 max-w-prose text-sm ${MUTED}`}>
          Not reported means Google does not say which keyword matched. That is normal for Performance Max, which has no keywords. Searches from campaigns without keywords cannot be added or excluded here.
        </p>
      )}
    </div>
  )
}
