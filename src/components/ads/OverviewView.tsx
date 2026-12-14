import Link from 'next/link'
import type { AdsAccountSummary, AdsRange, AdsResult } from '@/types/ads'
import { RANGE_WORDS, customerId, money, onePlace, whole } from './format'
import { EmptyPanel, ErrorPanel, FOCUS, Freshness, MUTED, PANEL, RangeSwitcher, TEXT, TONE } from './ui'

export function OverviewView({ range, result }: { range: AdsRange; result: AdsResult<AdsAccountSummary[]> }) {
  const summaries = result.ok ? result.data : []
  const oldest = summaries.map(s => s.fetchedAt).sort()[0]

  return (
    <div className="@container p-4 lg:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={`text-2xl font-bold ${TEXT}`}>Ads</h1>
          <p className={`mt-1 text-sm ${MUTED}`}>What each Google Ads account is running and what it cost, {RANGE_WORDS[range]}.</p>
        </div>
        <RangeSwitcher range={range} hrefFor={option => `/dashboard/ads?range=${option}`} />
      </div>

      {!result.ok && <ErrorPanel error={result.error} />}

      {result.ok && summaries.length === 0 && (
        <EmptyPanel title="No accounts are connected">
          An account shows up here once its Google Ads customer number is set up for this dashboard.
        </EmptyPanel>
      )}

      {oldest && (
        <>
          <div className="mb-5">
            <Freshness fetchedAt={oldest} />
          </div>
          <ul className="grid max-w-5xl grid-cols-1 gap-5 @3xl:grid-cols-2">
            {summaries.map(summary => <AccountCard key={summary.account.key} summary={summary} range={range} />)}
          </ul>
        </>
      )}
    </div>
  )
}

function AccountCard({ summary, range }: { summary: AdsAccountSummary; range: AdsRange }) {
  const { account, totals, enabledCampaigns, dailyBudget } = summary
  const running = enabledCampaigns > 0
  const rows: [string, string][] = [
    ['Clicks', whole(totals.clicks)],
    ['Average cost per click', money(totals.avgCpc, account.currency)],
    ['Conversions', onePlace(totals.conversions)],
    ['Conversion value, as Google counts it', money(totals.conversionValue, account.currency)],
    ['Campaigns switched on', whole(enabledCampaigns)],
    ['Daily budget across them', running ? money(dailyBudget, account.currency) : 'None'],
  ]

  return (
    <li className={`${PANEL} relative min-w-0 p-6 transition-colors hover:bg-[#1a1a24]`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className={`text-lg font-semibold ${TEXT}`}>
          <Link
            href={`/dashboard/ads/${account.key}?range=${range}`}
            className={`rounded after:absolute after:inset-0 after:rounded-2xl ${FOCUS}`}
          >
            {account.name}
          </Link>
        </h2>
        <p className={`text-sm ${running ? TONE.good : MUTED}`}>{running ? 'Running' : 'Nothing switched on'}</p>
      </div>
      <p className={`mt-0.5 text-sm ${MUTED}`}>Account {customerId(account.customerId)}, in {account.currency}</p>

      <dl className="mt-5">
        <div className="flex items-baseline justify-between gap-4 border-b border-[#1e1e2e] pb-3">
          <dt className={`text-sm ${TEXT}`}>Spent</dt>
          <dd className={`text-2xl font-bold tabular-nums ${TEXT}`}>{money(totals.cost, account.currency)}</dd>
        </div>
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 border-b border-[#1e1e2e] py-2.5 last:border-0 last:pb-0">
            <dt className={`text-sm ${MUTED}`}>{label}</dt>
            <dd className={`text-sm font-medium tabular-nums ${TEXT}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </li>
  )
}
