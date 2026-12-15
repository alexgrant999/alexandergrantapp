'use client'
import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import type { AdsAdGroupRow, AdsCampaignRow } from '@/types/ads'
import { EditButton } from './EditFlow'
import { day, money, whole } from './format'
import { adsHref, type AdsNav } from './params'
import { SortHead, compareBy, useSort, type SortValue } from './sort'
import { EmptyPanel, FOCUS, MUTED, MetricCells, MoreFiguresSwitch, NAME_LINK, ROW, STATUS_WORD, STICKY, TD, TD_NUM, TEXT, TONE, TablePanel, metricColumns, metricSort, type MetricKey, type Tone } from './ui'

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

const NAME_COLUMN = 'min-w-[11rem] max-w-[12rem] break-words shadow-[1px_0_0_#1e1e2e] md:min-w-[13rem] md:max-w-none'
// With the four lead figures there is room to spare, and the names get it.
const NAME_ROOMY = 'md:w-[24rem]'
// A status or a budget with its one action beside it. The words may wrap, the button stays on the first line, level with the name.
const WITH_ACTION = 'flex items-start gap-x-1'

export function CampaignsTable({ campaigns, adGroups, currency, nav }: { campaigns: AdsCampaignRow[]; adGroups: AdsAdGroupRow[]; currency: string; nav: AdsNav }) {
  const { sort, toggle } = useSort<SortKey>({ key: 'cost', dir: 'desc' })
  const [more, setMore] = useState(false)
  // Campaigns pressed since the page opened. Narrowed to one campaign or ad group, groups start open and a press closes them.
  const [pressed, setPressed] = useState<string[]>([])
  const narrowed = Boolean(nav.scope?.campaignId || nav.scope?.adGroupId)

  if (campaigns.length === 0) {
    return (
      <EmptyPanel title="No campaigns to show">
        Nothing was switched on or shown to anyone in this range. Paused campaigns with no activity are left out, so try a longer range to see older ones.
      </EmptyPanel>
    )
  }

  const showCalls = adGroups.some(group => group.bookedCalls !== null)
  const metrics = metricColumns(more)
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
  const fixedBudgets = campaigns.some(campaign => campaign.status !== 'REMOVED' && campaign.dailyBudget !== null && !campaign.budgetEditable)

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className={`text-base font-semibold ${TEXT}`}>
          {nav.scope?.adGroupId ? 'This ad group, under its campaign' : narrowed ? 'This campaign and its ad groups' : `${whole(campaigns.length)} ${campaigns.length === 1 ? 'campaign' : 'campaigns'}`}
        </h3>
        <MoreFiguresSwitch more={more} onChange={setMore} />
      </div>

      <TablePanel label="Campaigns. Open a campaign to see its ad groups, which sort inside it.">
        <thead>
          <tr className="border-b border-[#1e1e2e]">
            <SortHead label="Campaign" sortKey="name" {...head} className={`${STICKY} bg-[#16161f] shadow-[1px_0_0_#1e1e2e]`} />
            <SortHead label="Status" sortKey="status" {...head} />
            <SortHead label="Daily budget" sortKey="budget" numeric {...head} />
            {metrics.map(column => <SortHead key={column.key} label={column.label} sortKey={column.key} numeric {...head} />)}
            {showCalls && <SortHead label="Booked calls" sortKey="calls" numeric {...head} />}
          </tr>
        </thead>
        {[...campaigns].sort(compareBy(campaignValue[sort.key], sort.dir)).map(campaign => {
          const live = campaign.status === 'ENABLED'
          const groups = groupsOf(campaign).sort(compareBy(groupValue[sort.key], sort.dir))
          const calls = callsOf(campaign)
          const open = pressed.includes(campaign.id) !== narrowed
          const selected = nav.scope?.campaignId === campaign.id && !nav.scope.adGroupId
          const about = <span className="sr-only"> the campaign {campaign.name}</span>
          return (
            <tbody key={campaign.id} className="border-b border-[#1e1e2e] last:border-0">
              <tr className={`${ROW} bg-[#13131a]`}>
                <th scope="row" className={`${STICKY} ${NAME_COLUMN} ${more ? '' : NAME_ROOMY} bg-[#13131a] py-0 pr-3 pl-1 text-left align-top text-sm font-normal`}>
                  <span className="flex items-start">
                    {groups.length > 0 ? (
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={`campaign-groups-${campaign.id}`}
                        onClick={() => setPressed(now => (now.includes(campaign.id) ? now.filter(id => id !== campaign.id) : [...now, campaign.id]))}
                        className={`-mb-3 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg ${MUTED} hover:text-[#e8e8f0] ${FOCUS}`}
                      >
                        <ChevronRight size={16} aria-hidden="true" className={`transition-transform ${open ? 'rotate-90' : ''}`} />
                        <span className="sr-only">
                          {open ? 'Hide' : 'Show'} the {whole(groups.length)} {groups.length === 1 ? 'ad group' : 'ad groups'} in {campaign.name}
                        </span>
                      </button>
                    ) : (
                      <span className="w-2 shrink-0 md:w-11" />
                    )}
                    <span className="min-w-0 pt-3">
                      {selected ? (
                        <span className={live ? `font-semibold ${TEXT}` : MUTED}>{campaign.name}</span>
                      ) : (
                        <Link href={adsHref({ ...nav, tab: 'summary', scope: { campaignId: campaign.id } })} className={`${NAME_LINK} ${live ? `font-semibold ${TEXT}` : MUTED}`}>
                          {campaign.name}
                        </Link>
                      )}
                    </span>
                  </span>
                  {/* Under the name at full width on a phone, where the column is narrow, and in line with it from md up. */}
                  <span className={`mt-0.5 block pb-3 pl-2 text-sm md:pl-11 ${MUTED}`}>
                    {terms(campaign, currency)}
                    {groups.length > 0 && ` · ${whole(groups.length)} ${groups.length === 1 ? 'ad group' : 'ad groups'}`}
                  </span>
                </th>
                <td className="px-3 py-0 align-top text-sm">
                  <span className={WITH_ACTION}>
                    <span className={`py-3 ${TONE[servingTone(campaign)]}`}>{campaign.serving}</span>
                    {campaign.status !== 'REMOVED' && (
                      <EditButton intent={{ kind: 'setCampaignStatus', campaignId: campaign.id, campaignName: campaign.name, status: live ? 'PAUSED' : 'ENABLED' }}>
                        {live ? 'Pause' : 'Switch on'}{about}
                      </EditButton>
                    )}
                  </span>
                </td>
                <td className="px-3 py-0 text-right align-top text-sm tabular-nums whitespace-nowrap">
                  <span className={`${WITH_ACTION} justify-end ${live ? TEXT : MUTED}`}>
                    <span className="py-3">{money(campaign.dailyBudget, currency)}</span>
                    {campaign.status !== 'REMOVED' && campaign.budgetEditable && campaign.dailyBudget !== null && (
                      <EditButton intent={{ kind: 'setCampaignBudget', campaignId: campaign.id, campaignName: campaign.name, dailyBudget: campaign.dailyBudget }}>
                        Change<span className="sr-only"> the daily budget of {campaign.name}</span>
                      </EditButton>
                    )}
                  </span>
                </td>
                <MetricCells metrics={campaign.metrics} currency={currency} quiet={!live} more={more} />
                {showCalls && <td className={`${TD_NUM} ${live ? TEXT : MUTED}`}>{calls === null ? '' : whole(calls)}</td>}
              </tr>
              {open &&
                groups.map((group, i) => {
                  const groupOn = group.status === 'ENABLED'
                  const groupLive = live && groupOn
                  return (
                    <tr key={group.id} id={i === 0 ? `campaign-groups-${campaign.id}` : undefined} className={ROW}>
                      <th scope="row" className={`${TD} ${STICKY} ${NAME_COLUMN} bg-[#16161f] pl-6 text-left font-normal md:pl-12 ${groupLive ? TEXT : MUTED}`}>
                        <Link href={adsHref({ ...nav, tab: group.takesKeywords ? 'keywords' : 'ads', scope: { adGroupId: group.id } })} className={NAME_LINK}>
                          {group.name}
                        </Link>
                      </th>
                      <td className="px-3 py-0 align-top text-sm">
                        <span className={WITH_ACTION}>
                          <span className={`py-3 ${groupLive ? TONE.good : MUTED}`}>{groupOn && !live ? 'On, campaign is not' : STATUS_WORD[group.status]}</span>
                          {group.status !== 'REMOVED' && (
                            <EditButton intent={{ kind: 'setAdGroupStatus', adGroupId: group.id, adGroupName: group.name, status: groupOn ? 'PAUSED' : 'ENABLED' }}>
                              {groupOn ? 'Pause' : 'Switch on'}<span className="sr-only"> the ad group {group.name}</span>
                            </EditButton>
                          )}
                        </span>
                      </td>
                      <td className={TD_NUM} />
                      <MetricCells metrics={group.metrics} currency={currency} quiet={!groupLive} more={more} />
                      {showCalls && <td className={`${TD_NUM} ${groupLive ? TEXT : MUTED}`}>{group.bookedCalls === null ? '' : whole(group.bookedCalls)}</td>}
                    </tr>
                  )
                })}
            </tbody>
          )
        })}
      </TablePanel>

      <p className={`mt-3 max-w-prose text-sm ${MUTED}`}>
        Pause, Switch on and Change each show what would happen and ask before anything is sent to Google.
        {fixedBudgets && ' A budget with no Change beside it is shared between campaigns or is not a daily one, so it is changed in Google Ads itself.'}
        {campaigns.some(campaign => groupsOf(campaign).length === 0) && ' A campaign with nothing to open has no ad groups to show: Performance Max has none, and paused ones with no activity in this range are left out.'}
      </p>
    </div>
  )
}
