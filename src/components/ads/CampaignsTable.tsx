'use client'
import Link from 'next/link'
import type { AdsAdGroupRow, AdsCampaignRow } from '@/types/ads'
import { day, money, whole } from './format'
import { adsHref, type AdsNav } from './params'
import { SortHead, compareBy, useSort, type SortValue } from './sort'
import { EmptyPanel, METRIC_COLUMNS, MUTED, MetricCells, NAME_LINK, ROW, STATUS_WORD, STICKY, TD, TD_NUM, TEXT, TONE, TablePanel, metricSort, type MetricKey, type Tone } from './ui'

type SortKey = 'name' | 'status' | 'budget' | 'calls' | MetricKey

function servingTone(campaign: AdsCampaignRow): Tone {
  if (campaign.status !== 'ENABLED') return 'plain'
  return campaign.serving === 'Serving' ? 'good' : 'waiting'
}

function terms(campaign: AdsCampaignRow, currency: string): string {
  const cap = campaign.cpcCap === null ? '' : `, up to ${money(campaign.cpcCap, currency)} a click`
  const end = campaign.endDate ? ` · Ends ${day(campaign.endDate)}` : ''
  return `${campaign.channel} · ${campaign.bidding}${cap}${end}`
}

const NAME_COLUMN = 'min-w-[9.5rem] max-w-[11rem] break-words shadow-[1px_0_0_#1e1e2e] md:min-w-[15rem] md:max-w-none'

export function CampaignsTable({ campaigns, adGroups, currency, nav }: { campaigns: AdsCampaignRow[]; adGroups: AdsAdGroupRow[]; currency: string; nav: AdsNav }) {
  const { sort, toggle } = useSort<SortKey>({ key: 'cost', dir: 'desc' })

  if (campaigns.length === 0) {
    return (
      <EmptyPanel title="No campaigns to show">
        Nothing was switched on or shown to anyone in this range. Paused campaigns with no activity are left out, so try a longer range to see older ones.
      </EmptyPanel>
    )
  }

  const showCalls = adGroups.some(group => group.bookedCalls !== null)
  const columns = 3 + METRIC_COLUMNS.length + (showCalls ? 1 : 0)
  const groupsOf = (campaign: AdsCampaignRow) => adGroups.filter(group => group.campaignId === campaign.id)
  // A campaign's booked calls are its ad groups' added up, null when none of them is counted.
  const callsOf = (campaign: AdsCampaignRow) => {
    const counted = groupsOf(campaign).filter(group => group.bookedCalls !== null)
    return counted.length === 0 ? null : counted.reduce((sum, group) => sum + (group.bookedCalls ?? 0), 0)
  }

  const campaignValue: Record<SortKey, (row: AdsCampaignRow) => SortValue> = {
    ...metricSort,
    name: row => row.name,
    status: row => row.serving,
    budget: row => row.dailyBudget,
    calls: callsOf,
  }
  // Ad groups have no budget of their own, so that column leaves them in the order they came.
  const groupValue: Record<SortKey, (row: AdsAdGroupRow) => SortValue> = {
    ...metricSort,
    name: row => row.name,
    status: row => STATUS_WORD[row.status],
    budget: () => null,
    calls: row => row.bookedCalls,
  }
  const head = { sort, onSort: toggle }

  return (
    <TablePanel label="Campaigns, each with its ad groups under it. Ad groups sort inside their campaign.">
      <thead>
        <tr className="border-b border-[#1e1e2e]">
          <SortHead label="Campaign and its ad groups" sortKey="name" {...head} className={`${STICKY} bg-[#16161f] shadow-[1px_0_0_#1e1e2e]`} />
          <SortHead label="Status" sortKey="status" {...head} />
          <SortHead label="Daily budget" sortKey="budget" numeric {...head} />
          {METRIC_COLUMNS.map(column => <SortHead key={column.key} label={column.label} sortKey={column.key} numeric {...head} />)}
          {showCalls && <SortHead label="Booked calls" sortKey="calls" numeric {...head} />}
        </tr>
      </thead>
      {[...campaigns].sort(compareBy(campaignValue[sort.key], sort.dir)).map(campaign => {
        const live = campaign.status === 'ENABLED'
        const groups = groupsOf(campaign).sort(compareBy(groupValue[sort.key], sort.dir))
        const calls = callsOf(campaign)
        // A campaign opens on its keywords where it has ad groups that take them, on its ads where it has other ad groups (YouTube), otherwise on what people searched.
        const opens = groups.some(group => group.takesKeywords) ? 'keywords' : groups.length > 0 ? 'ads' : 'search-terms'
        return (
          <tbody key={campaign.id} className="border-b border-[#1e1e2e] last:border-0">
            <tr className={`${ROW} bg-[#13131a]`}>
              <th scope="row" className={`${TD} ${STICKY} ${NAME_COLUMN} bg-[#13131a] text-left font-normal`}>
                <Link
                  href={adsHref({ ...nav, tab: opens, scope: { campaignId: campaign.id } })}
                  className={`${NAME_LINK} ${live ? `font-semibold ${TEXT}` : MUTED}`}
                >
                  {campaign.name}
                </Link>
                <span className={`mt-0.5 block text-sm ${MUTED}`}>{terms(campaign, currency)}</span>
              </th>
              <td className={`${TD} min-w-[6rem] ${TONE[servingTone(campaign)]}`}>{campaign.serving}</td>
              <td className={`${TD_NUM} ${live ? TEXT : MUTED}`}>{money(campaign.dailyBudget, currency)}</td>
              <MetricCells metrics={campaign.metrics} currency={currency} quiet={!live} />
              {showCalls && <td className={`${TD_NUM} ${live ? TEXT : MUTED}`}>{calls === null ? '' : whole(calls)}</td>}
            </tr>
            {groups.length === 0 && (
              <tr>
                <td colSpan={columns} className={`${TD} pl-9 ${MUTED}`}>
                  No ad groups to show. That is normal for Performance Max, which has none, and for ad groups that were paused with no activity in this range.
                </td>
              </tr>
            )}
            {groups.map(group => {
              const groupLive = live && group.status === 'ENABLED'
              return (
                <tr key={group.id} className={ROW}>
                  <th scope="row" className={`${TD} ${STICKY} ${NAME_COLUMN} bg-[#16161f] pl-6 text-left font-normal md:pl-9 ${groupLive ? TEXT : MUTED}`}>
                    <Link href={adsHref({ ...nav, tab: group.takesKeywords ? 'keywords' : 'ads', scope: { adGroupId: group.id } })} className={NAME_LINK}>
                      {group.name}
                    </Link>
                  </th>
                  <td className={`${TD} ${group.status === 'ENABLED' && live ? TONE.good : MUTED}`}>
                    {group.status === 'ENABLED' && !live ? 'On, campaign is not' : STATUS_WORD[group.status]}
                  </td>
                  <td className={TD_NUM} />
                  <MetricCells metrics={group.metrics} currency={currency} quiet={!groupLive} />
                  {showCalls && (
                    <td className={`${TD_NUM} ${groupLive ? TEXT : MUTED}`}>{group.bookedCalls === null ? '' : whole(group.bookedCalls)}</td>
                  )}
                </tr>
              )
            })}
          </tbody>
        )
      })}
    </TablePanel>
  )
}
