import type { AdsAdGroupRow, AdsCampaignRow } from '@/types/ads'
import { day, money, whole } from './format'
import { EmptyPanel, FIRST, MUTED, METRIC_HEADS, MetricCells, MetricHeads, ROW, STATUS_WORD, TD, TD_NUM, TEXT, TH, TH_NUM, TONE, TablePanel, type Tone } from './ui'

function servingTone(campaign: AdsCampaignRow): Tone {
  if (campaign.status !== 'ENABLED') return 'plain'
  return campaign.serving === 'Serving' ? 'good' : 'waiting'
}

function terms(campaign: AdsCampaignRow, currency: string): string {
  const cap = campaign.cpcCap === null ? '' : `, up to ${money(campaign.cpcCap, currency)} a click`
  const end = campaign.endDate ? ` · Ends ${day(campaign.endDate)}` : ''
  return `${campaign.channel} · ${campaign.bidding}${cap}${end}`
}

export function CampaignsTable({ campaigns, adGroups, currency }: { campaigns: AdsCampaignRow[]; adGroups: AdsAdGroupRow[]; currency: string }) {
  if (campaigns.length === 0) {
    return (
      <EmptyPanel title="No campaigns to show">
        Nothing was switched on or shown to anyone in this range. Paused campaigns with no activity are left out, so try a longer range to see older ones.
      </EmptyPanel>
    )
  }

  const showCalls = adGroups.some(group => group.bookedCalls !== null)
  const columns = 3 + METRIC_HEADS.length + (showCalls ? 1 : 0)

  return (
    <TablePanel label="Campaigns, each with its ad groups under it">
      <thead>
        <tr className="border-b border-[#1e1e2e]">
          <th scope="col" className={`${TH} ${FIRST} bg-[#16161f]`}>Campaign and its ad groups</th>
          <th scope="col" className={TH}>Status</th>
          <th scope="col" className={TH_NUM}>Daily budget</th>
          <MetricHeads />
          {showCalls && <th scope="col" className={TH_NUM}>Booked calls</th>}
        </tr>
      </thead>
      {campaigns.map(campaign => {
        const live = campaign.status === 'ENABLED'
        const groups = adGroups.filter(group => group.campaignId === campaign.id)
        return (
          <tbody key={campaign.id} className="border-b border-[#1e1e2e] last:border-0">
            <tr className={`${ROW} bg-[#13131a]`}>
              <th scope="row" className={`${TD} ${FIRST} min-w-[15rem] bg-[#13131a] text-left font-normal`}>
                <span className={`block ${live ? `font-semibold ${TEXT}` : MUTED}`}>{campaign.name}</span>
                <span className={`mt-0.5 block text-sm ${MUTED}`}>{terms(campaign, currency)}</span>
              </th>
              <td className={`${TD} min-w-[6rem] ${TONE[servingTone(campaign)]}`}>{campaign.serving}</td>
              <td className={`${TD_NUM} ${live ? TEXT : MUTED}`}>{money(campaign.dailyBudget, currency)}</td>
              <MetricCells metrics={campaign.metrics} currency={currency} quiet={!live} />
              {showCalls && <td className={TD_NUM} />}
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
                  <th scope="row" className={`${TD} ${FIRST} bg-[#16161f] pl-9 text-left font-normal ${groupLive ? TEXT : MUTED}`}>{group.name}</th>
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
