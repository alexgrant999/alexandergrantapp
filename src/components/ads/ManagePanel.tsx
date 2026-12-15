'use client'
import Link from 'next/link'
import type { AdsAdGroupRow, AdsBoardCampaign, AdsRange, AdsResult, AdsSeries, AdsTab } from '@/types/ads'
import { EditButton } from './EditFlow'
import { OutcomeChart, SpendChart } from './charts'
import { customerId, money, whole } from './format'
import { adsHref } from './params'
import { FOCUS, LABEL, LINK, MUTED, NAME_LINK, STATUS_WORD, TEXT, TONE } from './ui'

const REPORTS: [AdsTab, string][] = [
  ['keywords', 'Keywords'],
  ['search-terms', 'Searches'],
  ['ads', 'Ads'],
  ['pages', 'Landing pages'],
  ['changes', 'Changes'],
]

const TALL_LINK = `inline-flex min-h-11 items-center text-sm ${LINK}`

function groupFigures(group: AdsAdGroupRow, currency: string): string {
  const parts = [`${money(group.metrics.cost, currency)} spent`, `${whole(group.metrics.clicks)} ${group.metrics.clicks === 1 ? 'click' : 'clicks'}`]
  if (group.bookedCalls !== null) parts.push(`${whole(group.bookedCalls)} booked ${group.bookedCalls === 1 ? 'call' : 'calls'}`)
  return parts.join(', ')
}

/**
 * What can be done to one campaign without leaving the list: its days, its status, its budget and its ad
 * groups. Sits inside the list's EditProvider, which is set to this campaign's account while it is open.
 */
export function ManagePanel({
  row,
  range,
  series,
  onClose,
}: {
  row: AdsBoardCampaign
  range: AdsRange
  /** The campaign's days, 'reading' while they are on their way, 'elsewhere' when this screen has no way to read them. */
  series: AdsResult<AdsSeries | null> | 'reading' | 'elsewhere'
  onClose: () => void
}) {
  const { account, campaign } = row
  const on = campaign.status === 'ENABLED'
  const groups = row.adGroups.filter(group => group.status !== 'REMOVED').sort((a, b) => b.metrics.cost - a.metrics.cost)
  const summary = adsHref({ accountKey: account.key, range, tab: 'summary', scope: { campaignId: campaign.id } })
  const about = <span className="sr-only"> {campaign.name}</span>

  return (
    <section aria-label={`Manage ${campaign.name}`} className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
        <div className="min-w-0">
          <h3 className={`text-base font-semibold break-words ${TEXT}`}>{campaign.name}</h3>
          <p className={`mt-0.5 text-sm ${MUTED}`}>
            {account.name}, account {customerId(account.customerId)}. {campaign.channel}, {campaign.bidding}.
          </p>
        </div>
        <button type="button" onClick={onClose} className={`-my-2 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-[#1e1e2e] px-4 text-sm font-semibold transition-colors hover:bg-[#252535] ${TEXT} ${FOCUS}`}>
          Close{about}
        </button>
      </div>

      <div aria-live="polite">
        {series === 'reading' && <p className={`flex min-h-11 items-center text-sm ${MUTED}`}>Reading this campaign&apos;s days from Google Ads…</p>}
        {series === 'elsewhere' && (
          <p className={`text-sm ${MUTED}`}>
            Its spend and results by day are on <Link href={summary} className={TALL_LINK}>this campaign&apos;s summary</Link>
          </p>
        )}
        {typeof series !== 'string' && series.ok && series.data && (
          <div className="grid grid-cols-1 gap-x-8 gap-y-5 @3xl:grid-cols-2">
            <SpendChart days={series.data.days} currency={account.currency} title={series.data.title} compact />
            <OutcomeChart days={series.data.days} kind={series.data.outcomeKind} title={series.data.title} compact />
          </div>
        )}
        {typeof series !== 'string' && !(series.ok && series.data) && (
          <p className={`max-w-prose text-sm ${MUTED}`}>
            <span className={`font-semibold ${TONE.bad}`}>The graphs for this campaign could not be read.</span> {series.ok ? '' : `${series.error} `}
            <Link href={summary} className={`relative after:absolute after:inset-x-0 after:-inset-y-3 ${LINK}`}>Open its summary instead</Link>
          </p>
        )}
      </div>

      <dl className="grid grid-cols-1 gap-x-8 border-t border-[#1e1e2e] @3xl:grid-cols-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-[#1e1e2e] py-1.5">
          <div>
            <dt className={LABEL}>Status</dt>
            <dd className={`text-sm ${row.verdict === 'not-running' ? MUTED : TEXT}`}>{campaign.serving}</dd>
          </div>
          <EditButton intent={{ kind: 'setCampaignStatus', campaignId: campaign.id, campaignName: campaign.name, status: on ? 'PAUSED' : 'ENABLED' }}>
            {on ? 'Pause campaign' : 'Switch campaign on'}{about}
          </EditButton>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-[#1e1e2e] py-1.5">
          <div className="min-h-11 content-center">
            <dt className={LABEL}>Daily budget</dt>
            <dd className={`text-sm tabular-nums ${TEXT}`}>
              {campaign.dailyBudget === null ? 'None set' : `${money(campaign.dailyBudget, account.currency)} a day`}
              {!campaign.budgetEditable && <span className={`block ${MUTED}`}>Shared or not daily, so it is changed in Google Ads itself.</span>}
            </dd>
          </div>
          {campaign.budgetEditable && campaign.dailyBudget !== null && (
            <EditButton intent={{ kind: 'setCampaignBudget', campaignId: campaign.id, campaignName: campaign.name, dailyBudget: campaign.dailyBudget }}>
              Change budget<span className="sr-only"> of {campaign.name}</span>
            </EditButton>
          )}
        </div>
      </dl>

      <div>
        <h4 className={LABEL}>Ad groups</h4>
        {groups.length === 0 ? (
          <p className={`mt-2 max-w-prose text-sm ${MUTED}`}>None to show. That is normal for Performance Max, where Google runs the campaign as one piece.</p>
        ) : (
          <ul className="mt-1">
            {groups.map(group => {
              const groupOn = group.status === 'ENABLED'
              return (
                <li key={group.id} className="flex flex-wrap items-center justify-between gap-x-4 border-b border-[#1e1e2e] py-1.5 last:border-0">
                  <div className="min-w-0 basis-56 grow">
                    <Link href={adsHref({ accountKey: account.key, range, tab: group.takesKeywords ? 'keywords' : 'ads', scope: { adGroupId: group.id } })} className={`inline-block text-sm break-words ${NAME_LINK} ${groupOn && on ? TEXT : MUTED}`}>
                      {group.name}
                    </Link>
                    <p className={`text-sm ${MUTED}`}>
                      <span className={groupOn && on ? TONE.good : MUTED}>{groupOn && !on ? 'On, campaign is not' : STATUS_WORD[group.status]}</span>. {groupFigures(group, account.currency)}
                    </p>
                  </div>
                  <EditButton intent={{ kind: 'setAdGroupStatus', adGroupId: group.id, adGroupName: group.name, status: groupOn ? 'PAUSED' : 'ENABLED' }}>
                    {groupOn ? 'Pause' : 'Switch on'}<span className="sr-only"> the ad group {group.name}</span>
                  </EditButton>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <nav aria-label={`Reports for ${campaign.name}`} className="flex flex-wrap items-center gap-x-5 border-t border-[#1e1e2e] pt-1">
        <span className={`text-sm ${MUTED}`}>Open this campaign&apos;s</span>
        {REPORTS.map(([tab, label]) => (
          <Link key={tab} href={adsHref({ accountKey: account.key, range, tab, scope: { campaignId: campaign.id } })} className={TALL_LINK}>
            {label}
          </Link>
        ))}
      </nav>
    </section>
  )
}
