import Link from 'next/link'
import type { AdsBoard, AdsBoardAccount, AdsDailyPoint, AdsRange, AdsResult } from '@/types/ads'
import { CampaignBoard, type SeriesLoader } from './CampaignBoard'
import { JumpSelect } from './JumpSelect'
import { RefreshButton } from './RefreshButton'
import { OutcomeChart, OutcomeRowsChart, SpendChart } from './charts'
import { RANGE_WORDS, money, whole } from './format'
import { EmptyPanel, ErrorPanel, FOCUS, Freshness, MUTED, PANEL, RangeLinks, RangeSelect, TEXT, TONE } from './ui'

type ReadAccount = Extract<AdsBoardAccount, { ok: true }>

const UNREAD = 'Could not be read'

function boardHref(range: AdsRange, accountKey: string | null): string {
  return `/dashboard/ads?range=${range}${accountKey ? `&account=${accountKey}` : ''}`
}

/** Every account's days on one calendar, so spend can be added day by day and the rows of bars line up. A day an account does not have counts as nothing spent and results unread. */
function sameDays(accounts: ReadAccount[]): AdsDailyPoint[][] {
  const dates = [...new Set(accounts.flatMap(account => account.series.days.map(day => day.date)))].sort()
  return accounts.map(account => {
    const byDate = new Map(account.series.days.map(day => [day.date, day]))
    return dates.map(date => byDate.get(date) ?? { date, cost: 0, clicks: 0, impressions: 0, outcomes: null, partial: false })
  })
}

function figuresFor(accounts: ReadAccount[], covers: string): { label: string; of: string; value: string }[] {
  const currency = accounts[0].account.currency
  const figures = [{ label: 'Spent', of: covers, value: money(accounts.reduce((sum, account) => sum + account.totals.cost, 0), currency) }]
  const alone = accounts.length === 1
  for (const { account, outcome, totals } of accounts) {
    if (outcome.kind === 'calls') {
      figures.push({ label: 'Booked calls', of: account.name, value: outcome.count === null ? UNREAD : whole(outcome.count) })
      if (alone) figures.push({ label: 'Cost per call', of: outcome.count ? account.name : 'No calls to divide by yet', value: money(outcome.count ? totals.cost / outcome.count : null, account.currency) })
    } else {
      figures.push({ label: 'Purchases', of: `${account.name}, as Google reports them`, value: outcome.count === null ? UNREAD : whole(outcome.count) })
      figures.push({ label: 'Purchase value', of: `${account.name}, as Google reports it`, value: outcome.value === null ? UNREAD : money(outcome.value, account.currency) })
      if (alone) figures.push({ label: 'Purchase value per $1 spent', of: 'As Google reports it', value: money(outcome.value !== null && totals.cost > 0 ? outcome.value / totals.cost : null, account.currency) })
    }
  }
  return figures
}

/** The thresholds behind the verdicts, in words, so a verdict can be checked against its rule. */
function rulesFor({ account, rules, outcome }: ReadAccount): string {
  if (outcome.kind === 'calls') {
    const each = rules.maxCostPerCall === null ? '' : ` at ${money(rules.maxCostPerCall, account.currency)} or less each`
    return `${account.name}: working means at least ${rules.minOutcomes} booked calls${each}. Not working means ${money(rules.spendWithNothing, account.currency)} or more spent with no calls, or ${rules.minOutcomes} or more calls that cost more than that each.`
  }
  const worth = rules.minValuePerDollar === null ? '' : ` worth at least ${rules.minValuePerDollar} times the spend`
  const clicks = rules.clicksWithNothing === null ? '' : ` over at least ${rules.clicksWithNothing} clicks`
  return `${account.name}: working means at least ${rules.minOutcomes} purchases${worth}, as Google reports them. Not working means ${money(rules.spendWithNothing, account.currency)} or more spent${clicks} with no purchases, or ${rules.minOutcomes} or more purchases worth less than that.`
}

export function BoardView({ range, accountKey, result, loadSeries }: { range: AdsRange; /** The account the address asks for, null for all of them. */ accountKey: string | null; result: AdsResult<AdsBoard>; loadSeries?: SeriesLoader }) {
  const all = result.ok ? result.data.accounts : []
  const chosen = all.find(entry => entry.account.key === accountKey) ?? null
  const shown = chosen ? [chosen] : all
  const read = shown.filter((entry): entry is ReadAccount => entry.ok)
  const failed = shown.filter(entry => !entry.ok)
  const everyone = all.length === 2 ? 'Both accounts' : 'All accounts'
  const covers = read.length === all.length ? everyone : `${read.map(entry => entry.account.name).join(' and ')} only`
  const campaigns = result.ok ? result.data.campaigns.filter(row => read.some(entry => entry.account.key === row.account.key)) : []
  const accountOptions = [{ label: everyone, key: null as string | null }, ...all.map(entry => ({ label: entry.account.name, key: entry.account.key as string | null }))]
  const days = read.length > 0 ? sameDays(read) : []
  const title = read[0]?.series.title ?? ''

  return (
    <div className="@container p-4 lg:p-8">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className={`text-2xl font-bold ${TEXT}`}>All campaigns</h1>
          <p className={`mt-1 text-sm ${MUTED}`}>
            {chosen ? `${chosen.account.name} only.` : `Every campaign in ${all.length === 2 ? 'both' : 'all'} Google Ads accounts.`} Figures are for {RANGE_WORDS[range]}.
          </p>
        </div>
        {result.ok && <Freshness fetchedAt={result.data.fetchedAt} />}
      </div>

      {all.length > 0 && (
        <>
          <div className="mb-5 grid grid-cols-2 items-start gap-3 @4xl:hidden">
            <JumpSelect label="Account" value={boardHref(range, chosen?.account.key ?? null)} options={accountOptions.map(option => ({ label: option.label, href: boardHref(range, option.key) }))} />
            <RangeSelect range={range} hrefFor={option => boardHref(option, chosen?.account.key ?? null)} />
          </div>
          <div className="mb-5 hidden flex-wrap items-center justify-between gap-3 @4xl:flex">
            <nav aria-label="Account" className="inline-flex gap-1 rounded-xl border border-[#1e1e2e] bg-[#16161f] p-1">
              {accountOptions.map(option => {
                const active = option.key === (chosen?.account.key ?? null)
                return (
                  <Link
                    key={option.label}
                    href={boardHref(range, option.key)}
                    aria-current={active ? 'true' : undefined}
                    className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm transition-colors ${FOCUS} ${
                      active ? `bg-[#6c63ff]/20 font-semibold ${TEXT}` : `${MUTED} hover:bg-[#1e1e2e] hover:text-[#e8e8f0]`
                    }`}
                  >
                    {option.label}
                  </Link>
                )
              })}
            </nav>
            <RangeLinks range={range} hrefFor={option => boardHref(option, chosen?.account.key ?? null)} className="inline-flex" />
          </div>
        </>
      )}

      {!result.ok && <ErrorPanel error={result.error} />}
      {result.ok && all.length === 0 && (
        <EmptyPanel title="No accounts are connected">An account shows up here once its Google Ads customer number is set up for this dashboard.</EmptyPanel>
      )}

      {failed.map(entry => entry.ok ? null : (
        <div key={entry.account.key} className={`${PANEL} mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4`}>
          <div className="min-w-0">
            <p className={`max-w-prose text-sm ${TEXT}`}>
              <span className={`font-semibold ${TONE.bad}`}>{entry.account.name} could not be read.</span> {entry.error}
            </p>
            <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>
              Nothing in Google Ads has changed.{read.length > 0 ? ` Everything below covers ${read.map(other => other.account.name).join(' and ')} only.` : ''}
            </p>
          </div>
          <RefreshButton label={`Try ${entry.account.name} again`} />
        </div>
      ))}

      {read.length > 0 && (
        <>
          <section aria-labelledby="board-figures">
            <h2 id="board-figures" className="sr-only">Totals</h2>
            <dl className="mb-5 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-[#1e1e2e] py-4 @3xl:grid-cols-4">
              {figuresFor(read, covers).map((figure, index) => (
                <div key={figure.label} className={index === 0 ? 'col-span-2 @3xl:col-span-1' : ''}>
                  <dt className={`text-sm ${TEXT}`}>{figure.label}</dt>
                  <dd className={`mt-0.5 font-bold ${figure.value === UNREAD ? `text-base ${TONE.bad}` : `${index === 0 ? 'text-3xl' : 'text-2xl'} ${TEXT}`}`}>{figure.value}</dd>
                  <dd className={`mt-0.5 text-sm ${MUTED}`}>{figure.of}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="board-days" className={`${PANEL} mb-8 grid grid-cols-1 gap-x-10 gap-y-6 px-5 py-4 @3xl:grid-cols-2`}>
            <h2 id="board-days" className="sr-only">Day by day</h2>
            <SpendChart
              days={days[0].map((day, index) => ({ ...day, cost: days.reduce((sum, account) => sum + account[index].cost, 0), outcomes: null, partial: days.some(account => account[index].partial) }))}
              currency={read[0].account.currency}
              title={read.length > 1 ? `${title}, ${everyone.toLowerCase()} added together` : title}
              compact
            />
            {read.length > 1 ? (
              <OutcomeRowsChart rows={read.map((entry, index) => ({ name: entry.account.name, kind: entry.series.outcomeKind, days: days[index] }))} title={`${title}, each account on its own scale`} compact />
            ) : (
              <OutcomeChart days={days[0]} kind={read[0].series.outcomeKind} title={title} compact />
            )}
          </section>

          <section aria-labelledby="board-campaigns">
            <h2 id="board-campaigns" className="sr-only">Campaigns</h2>
            <CampaignBoard campaigns={campaigns} range={range} loadSeries={loadSeries} />
            <details className="group mt-2">
              <summary className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg text-sm text-[#8b85ff] underline-offset-4 hover:underline ${FOCUS}`}>How the verdicts are decided</summary>
              <div className={`flex max-w-prose flex-col gap-2 pb-4 text-sm ${MUTED}`}>
                <p>A verdict always looks at the last 30 complete days, whatever dates are chosen above, so a quiet week does not change it.</p>
                {read.map(entry => <p key={entry.account.key}>{rulesFor(entry)}</p>)}
                <p>
                  Not running means paused, ended, not started or unable to show. Too early to tell means shown on fewer than {read[0].rules.minDaysShown} days, results that could not be read, or anything between working and not working.
                </p>
              </div>
            </details>
          </section>
        </>
      )}
    </div>
  )
}
