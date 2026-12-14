import Link from 'next/link'
import type { AdsAccountRef, AdsAccountSummary, AdsOverviewCard, AdsRange, AdsResult } from '@/types/ads'
import { RefreshButton } from './RefreshButton'
import { RANGE_WORDS, customerId, money, onePlace, whole } from './format'
import { adsHref } from './params'
import { EmptyPanel, ErrorPanel, FOCUS, Freshness, MUTED, PANEL, RangeSwitcher, TEXT, TONE } from './ui'

export function OverviewView({ range, result }: { range: AdsRange; result: AdsResult<AdsOverviewCard[]> }) {
  const cards = result.ok ? result.data : []
  const oldest = cards.flatMap(card => (card.ok ? [card.summary.fetchedAt] : [])).sort()[0]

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

      {result.ok && cards.length === 0 && (
        <EmptyPanel title="No accounts are connected">
          An account shows up here once its Google Ads customer number is set up for this dashboard.
        </EmptyPanel>
      )}

      {oldest && (
        <div className="mb-5">
          <Freshness fetchedAt={oldest} />
        </div>
      )}
      {cards.length > 0 && (
        <ul className="grid max-w-5xl grid-cols-1 gap-5 @3xl:grid-cols-2">
          {cards.map(card =>
            card.ok ? <AccountCard key={card.summary.account.key} summary={card.summary} range={range} /> : <FailedCard key={card.account.key} account={card.account} error={card.error} />,
          )}
        </ul>
      )}
    </div>
  )
}

function AccountCard({ summary, range }: { summary: AdsAccountSummary; range: AdsRange }) {
  const { account, totals, enabledCampaigns, dailyBudget } = summary
  const running = enabledCampaigns > 0
  const rows: [string, string][] = [
    ['Conversions, as Google counts them', onePlace(totals.conversions)],
    ['Cost per conversion', money(totals.conversions > 0 ? totals.cost / totals.conversions : null, account.currency)],
    ['Conversion value, as Google counts it', money(totals.conversionValue, account.currency)],
    ['Clicks', whole(totals.clicks)],
    ['Average cost per click', money(totals.avgCpc, account.currency)],
    ['Campaigns switched on', whole(enabledCampaigns)],
    ['Daily budget across them', running ? money(dailyBudget, account.currency) : 'None'],
  ]

  return (
    <li className={`${PANEL} relative min-w-0 p-6 transition-colors hover:bg-[#1a1a24]`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className={`text-lg font-semibold ${TEXT}`}>
          <Link
            href={adsHref({ accountKey: account.key, range, tab: 'campaigns' })}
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

/** An account whose figures could not be read keeps its place, with the service's own sentence and a way to try again. */
function FailedCard({ account, error }: { account: AdsAccountRef; error: string }) {
  return (
    <li className={`${PANEL} min-w-0 p-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className={`text-lg font-semibold ${TEXT}`}>{account.name}</h2>
        <p className={`text-sm ${TONE.bad}`}>Could not be read</p>
      </div>
      <p className={`mt-0.5 text-sm ${MUTED}`}>Account {customerId(account.customerId)}, in {account.currency}</p>
      <p className={`mt-5 max-w-prose text-sm ${TEXT}`}>{error}</p>
      <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>Nothing in Google Ads has changed. The other accounts are not affected.</p>
      <div className="mt-5">
        <RefreshButton label={`Try ${account.name} again`} />
      </div>
    </li>
  )
}
