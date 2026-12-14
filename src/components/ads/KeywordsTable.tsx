import type { AdsAdGroupRow, AdsKeywordRow } from '@/types/ads'
import { EditButton } from './EditFlow'
import { EmptyPanel, FIRST, MUTED, METRIC_HEADS, MetricCells, MetricHeads, ROW, STATUS_WORD, TD, TEXT, TH, TONE, TablePanel } from './ui'

const MATCH_WORD: Record<AdsKeywordRow['matchType'], string> = { EXACT: 'Exact match', PHRASE: 'Phrase match', BROAD: 'Broad match' }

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

export function KeywordsTable({ keywords, adGroups, currency }: { keywords: AdsKeywordRow[]; adGroups: AdsAdGroupRow[]; currency: string }) {
  const groups = groupByAdGroup(keywords, adGroups)
  if (groups.length === 0) {
    return (
      <EmptyPanel title="No keywords to show">
        That is normal for Performance Max and YouTube campaigns, where Google picks the searches itself. Search campaigns list their ad groups and keywords here once they are switched on or have been shown in this range.
      </EmptyPanel>
    )
  }

  const columns = 4 + METRIC_HEADS.length

  return (
    <TablePanel label="Keywords, grouped by ad group">
      <thead>
        <tr className="border-b border-[#1e1e2e]">
          <th scope="col" className={`${TH} ${FIRST} bg-[#16161f]`}>Keyword</th>
          <th scope="col" className={TH}>Change</th>
          <th scope="col" className={TH}>Quality score</th>
          <th scope="col" className={TH}>Status</th>
          <MetricHeads />
        </tr>
      </thead>
      {groups.map(group => (
        <tbody key={group.adGroupId} className="border-b border-[#1e1e2e] last:border-0">
          <tr className={`${ROW} bg-[#13131a]`}>
            <th scope="rowgroup" colSpan={columns} className="px-3 py-1 text-left text-sm font-normal">
              <span className="flex min-h-11 flex-wrap items-center gap-x-3">
                <span>
                  <span className={`font-semibold ${TEXT}`}>{group.adGroupName}</span>
                  <span className={MUTED}> in {group.campaignName}</span>
                </span>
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
              <td colSpan={columns} className={`${TD} pl-9 ${MUTED}`}>
                {group.takesKeywords
                  ? 'No keywords to show in this ad group. It may have none yet, or only paused ones with no activity in this range.'
                  : 'This kind of ad group has no keywords. Google chooses who sees its ads, so there is nothing to add here.'}
              </td>
            </tr>
          )}
          {group.rows.map(keyword => {
            const live = keyword.status === 'ENABLED'
            const about = <span className="sr-only"> the keyword {keyword.text}</span>
            const target = { adGroupId: keyword.adGroupId, keywordId: keyword.id, text: keyword.text }
            return (
              <tr key={keyword.id} className={ROW}>
                <th scope="row" className={`${TD} ${FIRST} min-w-[13rem] bg-[#16161f] pl-9 text-left font-normal`}>
                  <span className={`block ${live ? TEXT : MUTED}`}>{keyword.text}</span>
                  <span className={`block ${MUTED}`}>{MATCH_WORD[keyword.matchType]}</span>
                </th>
                <td className="px-1 py-0 align-top whitespace-nowrap">
                  {keyword.status !== 'REMOVED' && (
                    <>
                      <EditButton intent={{ kind: 'setKeywordStatus', ...target, status: live ? 'PAUSED' : 'ENABLED' }}>
                        {live ? 'Pause' : 'Switch on'}{about}
                      </EditButton>
                      <EditButton intent={{ kind: 'replaceKeyword', ...target, matchType: keyword.matchType }}>Edit{about}</EditButton>
                      <EditButton intent={{ kind: 'removeKeyword', ...target }}>Remove{about}</EditButton>
                    </>
                  )}
                </td>
                <td className={`${TD} whitespace-nowrap ${keyword.qualityScore === null ? MUTED : qualityTone(keyword.qualityScore)}`}>
                  {keyword.qualityScore === null ? 'Not rated yet' : `${keyword.qualityScore} out of 10`}
                </td>
                <td className={`${TD} ${live ? TONE.good : MUTED}`}>{STATUS_WORD[keyword.status]}</td>
                <MetricCells metrics={keyword.metrics} currency={currency} quiet={!live} />
              </tr>
            )
          })}
        </tbody>
      ))}
    </TablePanel>
  )
}
