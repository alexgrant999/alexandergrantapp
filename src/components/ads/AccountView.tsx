import Link from 'next/link'
import { ADS_TABS, type AdsAccountRef, type AdsAccountReport, type AdsChangeRow, type AdsRange, type AdsResult, type AdsScope, type AdsScopeInfo, type AdsTab, type AdsVisitors } from '@/types/ads'
import { AdCards } from './AdCards'
import { CampaignsTable } from './CampaignsTable'
import { ChangesTable } from './ChangesTable'
import { EditProvider } from './EditFlow'
import { JumpSelect } from './JumpSelect'
import { KeywordsTable } from './KeywordsTable'
import { LandingPagesTable } from './LandingPagesTable'
import { RefreshButton } from './RefreshButton'
import { SearchTermsTable } from './SearchTermsTable'
import { SpendToReview } from './SpendToReview'
import { VisitorsView } from './VisitorsView'
import { RANGE_LABEL, RANGE_WORDS, customerId, money, onePlace, percent, whole } from './format'
import { adsHref, type AdsNav } from './params'
import { EmptyPanel, ErrorPanel, FOCUS, Freshness, LINK, MUTED, PANEL, RangeLinks, RangeSelect, TEXT, TONE } from './ui'

const TAB_LABEL: Record<AdsTab, string> = {
  campaigns: 'Campaigns',
  'search-terms': 'Search terms',
  keywords: 'Keywords',
  ads: 'Ads',
  pages: 'Landing pages',
  visitors: 'Visitors',
  changes: 'Changes',
}

function counts(report: AdsAccountReport): Partial<Record<AdsTab, number>> {
  return {
    campaigns: report.campaigns.length,
    'search-terms': report.searchTerms.length,
    keywords: report.keywords.length,
    ads: report.ads.length,
    pages: report.landingPages.length,
  }
}

// A text link with a 44px tap target that does not push the lines around it apart.
const STEP = `relative after:absolute after:inset-x-0 after:-inset-y-3 ${LINK}`

interface Props {
  account: AdsAccountRef
  range: AdsRange
  tab: AdsTab
  /** The campaign or ad group the address asks for. The report says what it resolved to. */
  requested: AdsScope
  /** True when the address carries a campaign or group value at all, readable or not, so a mistyped one still gets its line. */
  mistyped?: boolean
  result: AdsResult<AdsAccountReport>
  /** Fetched by the page only when its tab is the one showing. */
  visitors?: AdsResult<AdsVisitors>
  changes?: AdsResult<AdsChangeRow[]>
}

export function AccountView({ account, range, tab, requested, mistyped = false, result, visitors, changes }: Props) {
  const asked = requested.campaignId !== null || requested.adGroupId !== null
  const info = result.ok ? result.data.scope : null
  // With a report, links keep what it resolved to. Without one the names are unknown, so links keep what was asked for.
  const scope: AdsScope | null = result.ok ? info && { campaignId: info.campaignId, adGroupId: info.adGroupId } : asked ? requested : null
  const nav: AdsNav = { accountKey: account.key, range, scope }
  const count = result.ok ? counts(result.data) : {}
  const fixedDates = tab === 'changes'
  const wholeAccount = adsHref({ ...nav, tab, scope: null })
  const rangeHref = (option: AdsRange) => adsHref({ ...nav, range: option, tab })
  const independent = tab === 'visitors' || tab === 'changes'

  return (
    <div className="@container p-4 lg:p-8">
      <Trail account={account} range={range} tab={tab} info={info} wholeAccount={wholeAccount} />

      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-80">
          <h1 className={`text-2xl font-bold ${TEXT}`}>{account.name}</h1>
          <p className={`mt-1 text-sm ${MUTED}`}>
            Google Ads account {customerId(account.customerId)}.{fixedDates ? '' : ` Figures are for ${RANGE_WORDS[range]}, in ${account.currency}.`}
          </p>
          <Selection info={info} asked={asked || mistyped} readable={asked} failed={!result.ok} requested={requested} wholeAccount={wholeAccount} campaignHref={info ? adsHref({ ...nav, tab, scope: { campaignId: info.campaignId } }) : ''} />
        </div>
        <div className="hidden @4xl:block">
          {fixedDates ? <FixedDates range={range} boxed /> : <RangeLinks range={range} hrefFor={rangeHref} className="inline-flex" />}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 items-start gap-3 @4xl:hidden">
        <JumpSelect
          label="Report"
          value={adsHref({ ...nav, tab })}
          options={ADS_TABS.map(option => ({
            label: count[option] === undefined ? TAB_LABEL[option] : `${TAB_LABEL[option]} (${whole(count[option])})`,
            href: adsHref({ ...nav, tab: option }),
          }))}
        />
        {fixedDates ? <FixedDates range={range} /> : <RangeSelect range={range} hrefFor={rangeHref} />}
      </div>

      <nav aria-label="Reports for this account" className="mb-5 hidden gap-x-6 overflow-x-auto border-b border-[#1e1e2e] @4xl:flex">
        {ADS_TABS.map(option => {
          const active = option === tab
          const total = count[option]
          return (
            <Link
              key={option}
              href={adsHref({ ...nav, tab: option })}
              aria-current={active ? 'page' : undefined}
              className={`-mb-px inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-1 text-sm transition-colors ${FOCUS} focus-visible:ring-inset ${
                active ? `border-[#8b85ff] font-semibold ${TEXT}` : `border-transparent ${MUTED} hover:text-[#e8e8f0]`
              }`}
            >
              {TAB_LABEL[option]}
              {total !== undefined && <span className={`font-normal tabular-nums ${MUTED}`}>{whole(total)}</span>}
            </Link>
          )
        })}
      </nav>

      {result.ok && !fixedDates && <Totals report={result.data} />}
      {result.ok && (
        <div className="mb-5">
          <Freshness fetchedAt={result.data.fetchedAt} />
        </div>
      )}
      {!result.ok && !independent && <ErrorPanel error={result.error} />}
      {!result.ok && independent && (
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className={`max-w-prose text-sm ${MUTED}`}>
            <span className={`font-semibold ${TONE.bad}`}>The campaign figures could not be read.</span> {result.error}. This report is read on its own, so it is still here.
          </p>
          <RefreshButton label="Try again" />
        </div>
      )}

      <section aria-labelledby="ads-tab-title">
        <h2 id="ads-tab-title" className="sr-only">{TAB_LABEL[tab]}</h2>
        {result.ok && !independent && <ReportTab report={result.data} tab={tab} nav={nav} />}
        {tab === 'visitors' && visitors && (
          visitors.ok ? <VisitorsView visitors={visitors.data} nav={nav} /> : <EmptyPanel title="Visitor figures are not available">{visitors.error}</EmptyPanel>
        )}
        {tab === 'changes' && changes && (
          changes.ok ? <ChangesTable changes={changes.data} nav={nav} /> : <EmptyPanel title="The list of changes could not be read">{changes.error}</EmptyPanel>
        )}
      </section>
    </div>
  )
}

/** Ads / account / campaign / ad group. Every step but the last leads back out, on the same report and dates. */
function Trail({ account, range, tab, info, wholeAccount }: { account: AdsAccountRef; range: AdsRange; tab: AdsTab; info: AdsScopeInfo | null; wholeAccount: string }) {
  const steps: { name: string; href: string }[] = [
    { name: 'Ads', href: `/dashboard/ads?range=${range}` },
    { name: account.name, href: wholeAccount },
  ]
  if (info) steps.push({ name: info.campaignName, href: adsHref({ accountKey: account.key, range, tab, scope: { campaignId: info.campaignId } }) })
  if (info?.adGroupId && info.adGroupName !== null) steps.push({ name: info.adGroupName, href: adsHref({ accountKey: account.key, range, tab, scope: { adGroupId: info.adGroupId } }) })

  return (
    <nav aria-label="Breadcrumb" className="mb-2">
      <ol className={`flex min-h-11 flex-wrap items-center gap-x-2 gap-y-3 py-3 text-sm ${MUTED}`}>
        {steps.map((step, i) => {
          const last = i === steps.length - 1
          return (
            <li key={step.href} className="flex min-w-0 items-center gap-x-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {last ? <span aria-current="page" className={`break-words ${TEXT}`}>{step.name}</span> : <Link href={step.href} className={STEP}>{step.name}</Link>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** Says in plain words when the page covers less than the account, with the way back out. */
function Selection({
  info,
  asked,
  readable,
  failed,
  requested,
  wholeAccount,
  campaignHref,
}: {
  info: AdsScopeInfo | null
  asked: boolean
  /** False when the address value was not an id at all. */
  readable: boolean
  failed: boolean
  requested: AdsScope
  wholeAccount: string
  campaignHref: string
}) {
  if (!asked) return null
  const out = <Link href={wholeAccount} className={STEP}>Show the whole account</Link>
  const line = 'mt-3 max-w-prose text-sm leading-6'

  if (info) {
    return (
      <p className={`${line} ${TEXT}`}>
        Showing only <strong className="font-semibold">{info.adGroupName ?? info.campaignName}</strong>
        {info.adGroupName === null ? `, a ${info.channel} campaign. ` : <>, an ad group in <Link href={campaignHref} className={STEP}>{info.campaignName}</Link>. </>}
        {out}
      </p>
    )
  }
  if (failed) {
    return readable ? <p className={`${line} ${TEXT}`}>Narrowed to one {requested.adGroupId ? 'ad group' : 'campaign'}. {out}</p> : null
  }
  return <p className={`${line} ${MUTED}`}>The campaign or ad group in the address is not in this account for these dates, so this is the whole account.</p>
}

/** Stands where the date range goes on the Changes report, which Google keeps for 14 days whatever is chosen. */
function FixedDates({ range, boxed = false }: { range: AdsRange; boxed?: boolean }) {
  const rest = `Your choice, ${RANGE_LABEL[range]}, comes back on the other reports.`
  if (boxed) {
    return (
      <p className={`max-w-md rounded-xl border border-[#1e1e2e] bg-[#16161f] px-4 py-3 text-sm ${MUTED}`}>
        <strong className={`font-semibold ${TEXT}`}>Dates: last 14 days, always.</strong> {rest}
      </p>
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className={`text-sm font-medium ${TEXT}`}>Dates</p>
      <p className={`text-sm ${MUTED}`}>
        <span className={`flex min-h-11 items-center font-semibold ${TEXT}`}>Last 14 days, always</span>
        {rest}
      </p>
    </div>
  )
}

/** What it cost and what came of it, first. How it got there (clicks, views) sits under, quieter. */
function Totals({ report }: { report: AdsAccountReport }) {
  const { totals } = report
  const { currency } = report.account
  const counted = report.adGroups.filter(group => group.bookedCalls !== null)
  const results: [string, string][] = [
    ['Conversions', onePlace(totals.conversions)],
    ['Conversion value', money(totals.conversionValue, currency)],
    ['Cost per conversion', money(totals.conversions > 0 ? totals.cost / totals.conversions : null, currency)],
  ]
  if (counted.length > 0) results.push(['Booked calls', whole(counted.reduce((sum, group) => sum + (group.bookedCalls ?? 0), 0))])
  const traffic: [string, string][] = [
    ['Clicks', whole(totals.clicks)],
    ['Cost per click', money(totals.avgCpc, currency)],
    ['Times shown', whole(totals.impressions)],
    ['Click rate', percent(totals.ctr)],
  ]

  return (
    <div className={`${PANEL} mb-4 px-5 py-5`}>
      <dl className={`grid grid-cols-2 items-end gap-x-6 gap-y-4 ${counted.length > 0 ? '@2xl:grid-cols-5' : '@2xl:grid-cols-4'}`}>
        <div className="col-span-2 @2xl:col-span-1">
          <dt className={`text-sm ${MUTED}`}>Spent</dt>
          <dd className={`mt-1 text-3xl font-bold tabular-nums ${TEXT}`}>{money(totals.cost, currency)}</dd>
        </div>
        {results.map(([label, value]) => (
          <div key={label}>
            <dt className={`text-sm ${MUTED}`}>{label}</dt>
            <dd className={`mt-1 text-xl font-semibold tabular-nums ${TEXT}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={`mt-3 max-w-prose text-sm ${MUTED}`}>
        Conversions and their value are as Google counts them, which can be more than real orders.
        {counted.length > 0 ? ' Booked calls are bookings made on this site that came from an ad.' : ''}
      </p>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-1 border-t border-[#1e1e2e] pt-3">
        {traffic.map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-2">
            <dt className={`text-sm ${MUTED}`}>{label}</dt>
            <dd className={`text-sm tabular-nums ${TEXT}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function ReportTab({ report, tab, nav }: { report: AdsAccountReport; tab: AdsTab; nav: AdsNav }) {
  const { account } = report
  const currency = account.currency
  const campaignIdByAdGroup = Object.fromEntries(report.adGroups.filter(group => group.status !== 'REMOVED' && group.takesKeywords).map(group => [group.id, group.campaignId]))

  return (
    <EditProvider account={{ key: account.key, name: account.name, customerId: account.customerId }} nav={nav}>
      {tab === 'campaigns' && (
        <>
          <SpendToReview terms={report.searchTerms} currency={currency} campaignIdByAdGroup={campaignIdByAdGroup} nav={nav} range={report.range} />
          <CampaignsTable campaigns={report.campaigns} adGroups={report.adGroups} currency={currency} nav={nav} />
        </>
      )}
      {tab === 'search-terms' && <SearchTermsTable terms={report.searchTerms} currency={currency} campaignIdByAdGroup={campaignIdByAdGroup} nav={nav} />}
      {tab === 'keywords' && <KeywordsTable keywords={report.keywords} adGroups={report.adGroups} currency={currency} nav={nav} />}
      {tab === 'ads' && <AdCards ads={report.ads} currency={currency} nav={nav} campaignIdByAdGroup={Object.fromEntries(report.adGroups.map(group => [group.id, group.campaignId]))} />}
      {tab === 'pages' && <LandingPagesTable pages={report.landingPages} currency={currency} nav={nav} />}
    </EditProvider>
  )
}
