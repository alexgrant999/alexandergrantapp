'use client'
import { ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { Fragment, useState } from 'react'
import type { AdsAdGroupRow, AdsKeywordRow } from '@/types/ads'
import { EditButton } from './EditFlow'
import { whole } from './format'
import { adsHref, type AdsNav } from './params'
import { SortHead, sortRows, useSort, type SortValue } from './sort'
import { EmptyPanel, FOCUS, LINK, MUTED, MetricCells, MoreFiguresSwitch, NAME_LINK, ROW, STATUS_WORD, STICKY, TD, TEXT, TH, TONE, TablePanel, metricColumns, metricSort, type MetricKey } from './ui'

const MATCH_WORD: Record<AdsKeywordRow['matchType'], string> = { EXACT: 'Exact match', PHRASE: 'Phrase match', BROAD: 'Broad match' }

// The name column stays put at every width, narrower on a phone so the figures still have room beside it.
const NAME = `${STICKY} bg-[#16161f] shadow-[1px_0_0_#1e1e2e]`
// From md up the Change column stays at the right edge, so it is in reach however narrow the window is.
// A phone has no room for two pinned columns, so there it scrolls with the figures.
const PINNED_RIGHT = 'md:sticky md:right-0 md:z-10 bg-[#16161f] md:shadow-[-1px_0_0_#1e1e2e]'
const NAME_WIDTH = 'min-w-[9.5rem] max-w-[11rem] break-words md:min-w-[11rem] md:max-w-[22rem]'

// A name that opens its campaign or ad group, as in the Campaigns table, but 44px tall in its own right for cells where two sit together.
const TALL_LINK = `inline-flex min-h-11 items-center after:hidden ${NAME_LINK}`
type SortKey = 'keyword' | 'adGroup' | 'status' | 'quality' | MetricKey
type View = 'grouped' | 'flat'

const VALUES: Record<SortKey, (row: AdsKeywordRow) => SortValue> = {
  ...metricSort,
  keyword: row => row.text,
  adGroup: row => row.adGroupName,
  status: row => STATUS_WORD[row.status],
  quality: row => row.qualityScore,
}

function qualityTone(score: number): string {
  if (score >= 7) return TONE.good
  return score >= 5 ? TONE.waiting : TONE.bad
}

interface Group {
  adGroupId: string
  adGroupName: string
  campaignName: string
  takesKeywords: boolean
  rows: AdsKeywordRow[]
}

// Every ad group gets a section, even with no keywords yet, so there is somewhere to add the first one.
function groupByAdGroup(keywords: AdsKeywordRow[], adGroups: AdsAdGroupRow[]): Group[] {
  const groups = new Map<string, Group>()
  for (const adGroup of adGroups) {
    if (adGroup.status !== 'REMOVED') groups.set(adGroup.id, { adGroupId: adGroup.id, adGroupName: adGroup.name, campaignName: adGroup.campaignName, takesKeywords: adGroup.takesKeywords, rows: [] })
  }
  for (const keyword of keywords) {
    const group = groups.get(keyword.adGroupId)
    if (group) group.rows.push(keyword)
    else groups.set(keyword.adGroupId, { adGroupId: keyword.adGroupId, adGroupName: keyword.adGroupName, campaignName: keyword.campaignName, takesKeywords: true, rows: [keyword] })
  }
  return [...groups.values()]
}

export function KeywordsTable({ keywords, adGroups, currency, nav }: { keywords: AdsKeywordRow[]; adGroups: AdsAdGroupRow[]; currency: string; nav: AdsNav }) {
  const [view, setView] = useState<View>('grouped')
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [more, setMore] = useState(false)
  const { sort, toggle } = useSort<SortKey>({ key: 'cost', dir: 'desc' })

  const groups = groupByAdGroup(keywords, adGroups)
  if (groups.length === 0) {
    return (
      <EmptyPanel title="No keywords to show">
        That is normal for Performance Max and YouTube campaigns, where Google picks the searches itself. Search campaigns list their ad groups and keywords here once they are switched on or have been shown in this range.
        {nav.range !== '30d' && nav.range !== 'all' && (
          <Link href={adsHref({ ...nav, range: '30d', tab: 'keywords' })} className={`mt-2 flex min-h-11 w-fit items-center ${LINK}`}>See the last 30 days</Link>
        )}
      </EmptyPanel>
    )
  }

  const flat = view === 'flat' && groups.length > 1
  const metrics = metricColumns(more)
  const columns = metrics.length + (flat ? 5 : 4)
  const campaignIdOf = new Map(adGroups.map(adGroup => [adGroup.id, adGroup.campaignId]))
  const groupHref = (adGroupId: string) => adsHref({ ...nav, tab: 'keywords', scope: { adGroupId } })
  const campaignName = (adGroupId: string, name: string) => {
    const campaignId = campaignIdOf.get(adGroupId)
    return campaignId ? <Link href={adsHref({ ...nav, tab: 'keywords', scope: { campaignId } })} className={`${TALL_LINK} ${MUTED}`}>{name}</Link> : <span className={MUTED}>{name}</span>
  }

  const keywordRow = (keyword: AdsKeywordRow) => {
    const rowId = `${keyword.adGroupId}:${keyword.id}`
    const live = keyword.status === 'ENABLED'
    const open = openRow === rowId
    const about = <span className="sr-only"> the keyword {keyword.text}</span>
    const target = { adGroupId: keyword.adGroupId, keywordId: keyword.id, text: keyword.text }
    return (
      <Fragment key={rowId}>
        <tr className={open ? 'border-b border-transparent' : ROW}>
          <th scope="row" className={`${TD} ${NAME} ${NAME_WIDTH} text-left font-normal ${flat ? '' : 'pl-5 md:pl-9'}`}>
            <span className={`block ${live ? TEXT : MUTED}`}>{keyword.text}</span>
            <span className={`block ${MUTED}`}>{MATCH_WORD[keyword.matchType]}</span>
          </th>
          {flat && (
            <td className="min-w-[9rem] max-w-[14rem] px-3 py-0 align-top text-sm">
              <span className="flex flex-wrap items-center gap-x-3">
                <Link href={groupHref(keyword.adGroupId)} className={`${TALL_LINK} ${TEXT}`}>{keyword.adGroupName}</Link>
                {campaignName(keyword.adGroupId, keyword.campaignName)}
              </span>
            </td>
          )}
          <td className={`${TD} whitespace-nowrap ${live ? TONE.good : MUTED}`}>{STATUS_WORD[keyword.status]}</td>
          <MetricCells metrics={keyword.metrics} currency={currency} quiet={!live} more={more} />
          <td className={`${TD} whitespace-nowrap ${keyword.qualityScore === null ? MUTED : qualityTone(keyword.qualityScore)}`}>
            {keyword.qualityScore === null ? 'Not rated yet' : `${keyword.qualityScore} out of 10`}
          </td>
          <td className={`px-1 py-0 align-top whitespace-nowrap ${PINNED_RIGHT}`}>
            {keyword.status !== 'REMOVED' && (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`keyword-actions-${rowId}`}
                onClick={() => setOpenRow(open ? null : rowId)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm text-[#8b85ff] underline-offset-4 hover:underline ${FOCUS}`}
              >
                Change{about}
                <ChevronDown size={14} aria-hidden="true" className={open ? 'rotate-180' : ''} />
              </button>
            )}
          </td>
        </tr>
        {open && (
          <tr id={`keyword-actions-${rowId}`} className={`${ROW} bg-[#13131a]`}>
            <td colSpan={columns} className="px-1 py-0">
              <div className="sticky left-1 inline-flex max-w-[calc(100vw-3rem)] flex-wrap items-center gap-x-1">
                <span className={`px-2 text-sm ${MUTED}`}>Change &quot;{keyword.text}&quot;:</span>
                <EditButton intent={{ kind: 'setKeywordStatus', ...target, status: live ? 'PAUSED' : 'ENABLED' }}>
                  {live ? 'Pause' : 'Switch on'}{about}
                </EditButton>
                <EditButton intent={{ kind: 'replaceKeyword', ...target, matchType: keyword.matchType }}>Edit{about}</EditButton>
                <EditButton intent={{ kind: 'removeKeyword', ...target }}>Remove{about}</EditButton>
              </div>
            </td>
          </tr>
        )}
      </Fragment>
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {groups.length > 1 && (
          <div role="group" aria-label="How to list the keywords" className="inline-flex gap-1 rounded-xl border border-[#1e1e2e] bg-[#16161f] p-1">
            {([['grouped', 'By ad group'], ['flat', 'All in one list']] as [View, string][]).map(([option, label]) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => setView(option)}
                className={`inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded-lg px-4 text-sm transition-colors ${FOCUS} ${
                  view === option ? `bg-[#6c63ff]/20 font-semibold ${TEXT}` : `${MUTED} hover:bg-[#1e1e2e] hover:text-[#e8e8f0]`
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <p className={`text-sm ${MUTED}`} aria-live="polite">
          {whole(keywords.length)} {keywords.length === 1 ? 'keyword' : 'keywords'}
          {flat ? ', sorted across every ad group' : groups.length > 1 ? `, sorted inside each of ${groups.length} ad groups` : ''}
        </p>
        <div className="ml-auto">
          <MoreFiguresSwitch more={more} onChange={setMore} />
        </div>
      </div>

      <TablePanel label={flat ? 'Every keyword in one list' : 'Keywords, grouped by ad group'}>
        <thead>
          <tr className="border-b border-[#1e1e2e]">
            <SortHead label="Keyword" sortKey="keyword" sort={sort} onSort={toggle} className={NAME} />
            {flat && <SortHead label="Ad group" sortKey="adGroup" sort={sort} onSort={toggle} />}
            <SortHead label="Status" sortKey="status" sort={sort} onSort={toggle} />
            {metrics.map(column => <SortHead key={column.key} label={column.label} sortKey={column.key} sort={sort} onSort={toggle} numeric />)}
            <SortHead label="Quality score" sortKey="quality" sort={sort} onSort={toggle} />
            <th scope="col" className={`${TH} ${PINNED_RIGHT}`}>Change</th>
          </tr>
        </thead>
        {flat ? (
          <tbody>{sortRows(keywords, sort, VALUES).map(keywordRow)}</tbody>
        ) : (
          groups.map(group => (
            <tbody key={group.adGroupId} className="border-b border-[#1e1e2e] last:border-0">
              <tr className={`${ROW} bg-[#13131a]`}>
                <th scope="rowgroup" colSpan={columns} className="px-3 py-1 text-left text-sm font-normal">
                  <span className="sticky left-3 inline-flex max-w-[calc(100vw-4rem)] flex-wrap items-center gap-x-2">
                    <Link href={groupHref(group.adGroupId)} className={`${TALL_LINK} font-semibold ${TEXT}`}>{group.adGroupName}</Link>
                    <span className={MUTED}>in</span>
                    {campaignName(group.adGroupId, group.campaignName)}
                    {group.takesKeywords && (
                      <EditButton intent={{ kind: 'addKeyword', adGroupId: group.adGroupId, adGroupName: group.adGroupName, text: '', matchType: 'PHRASE' }}>
                        Add keyword<span className="sr-only"> to {group.adGroupName}</span>
                      </EditButton>
                    )}
                  </span>
                </th>
              </tr>
              {group.rows.length === 0 && (
                <tr>
                  <td colSpan={columns} className={`${TD} ${MUTED}`}>
                    <span className="sticky left-5 inline-block max-w-[calc(100vw-5rem)] md:left-9 md:max-w-prose">
                      {group.takesKeywords
                        ? 'No keywords to show in this ad group. It may have none yet, or only paused ones with no activity in this range.'
                        : 'This kind of ad group has no keywords. Google chooses who sees its ads, so there is nothing to add here.'}
                    </span>
                  </td>
                </tr>
              )}
              {sortRows(group.rows, sort, VALUES).map(keywordRow)}
            </tbody>
          ))
        )}
      </TablePanel>
    </div>
  )
}
