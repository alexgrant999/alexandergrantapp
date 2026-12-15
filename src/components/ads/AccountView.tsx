import Link from 'next/link'
import { ADS_TABS, type AdsAccountRef, type AdsAccountReport, type AdsChangeRow, type AdsRange, type AdsResult, type AdsScope, type AdsScopeInfo, type AdsSeries, type AdsTab, type AdsVisitors } from '@/types/ads'
import { AdCards } from './AdCards'
import { CampaignsTable } from './CampaignsTable'
import { ChangesTable } from './ChangesTable'
import { OutcomeChart, SpendChart } from './charts'
import { EditProvider } from './EditFlow'
import { JumpSelect } from './JumpSelect'
import { KeywordsTable } from './KeywordsTable'
import { LandingPagesTable } from './LandingPagesTable'
import { RefreshButton } from './RefreshButton'
import { SearchTermsTable } from './SearchTermsTable'
import { SpendToReview } from './SpendToReview'
import { VisitorsView } from './VisitorsView'
import { RANGE_WORDS, customerId, money, onePlace, percent, whole } from './format'
import { adsHref, type AdsNav } from './params'
import { EmptyPanel, ErrorPanel, FOCUS, Freshness, LINK, MUTED, PANEL, RangeLinks, RangeSelect, TEXT, TONE } from './ui'

const TAB_LABEL: Record<AdsTab, string> = {
  summary: 'Summary',
  'search-terms': 'Search terms',
  keywords: 'Keywords',
  ads: 'Ads',
  pages: 'Landing pages',
  visitors: 'Visitors',
  changes: 'Changes',
}

// How the line under the heading starts, before it says where and when.
const SHOWING: Record<AdsTab, string> = {
  summary: 'What was spent and what came of it',
  'search-terms': 'What people searched before clicking an ad',
  keywords: 'Keywords',
  ads: 'Ads',
  pages: 'Pages the ads send people to',
  visitors: 'What people did on the site after clicking an ad',
  changes: 'Latest 100 changes in 14 days',
}

function counts(report: AdsAccountReport): Partial<Record<AdsTab, number>> {
  return {
    'search-terms': report.searchTerms.length,
    keywords: report.keywords.length,
    ads: report.ads.length,
    pages: report.landingPages.length,
  }
}

// A text link with a 44px tap target that does not push the lines around it apart.
const STEP = `relative after:absolute after:inset-x-0 after:-inset-y-3.5 ${LINK}`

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
  /** The days behind the Summary graphs. Data is null when an ad group is selected, which has no graph. */
  series?: AdsResult<AdsSeries | null>
  /** False when the account has no Analytics connection, so Visitors is shown as unavailable instead of as a link. */
  visitorsConnected?: boolean
}

export function AccountView({ account, range, tab, requested, mistyped = false, result, visitors, changes, series, visitorsConnected = true }: Props) {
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
  // The tab being read stays a link even when unavailable, so its own message has somewhere to live.
  const off = (option: AdsTab) => option === 'visitors' && !visitorsConnected && tab !== 'visitors'

  return (
    <div className="@container p-4 lg:p-8">
      <Trail account={account} range={range} tab={tab} info={info} wholeAccount={wholeAccount} />

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h1 className={`min-w-0 flex-1 basis-80 text-2xl font-bold break-words ${TEXT}`}>{info ? (info.adGroupName ?? info.campaignName) : account.name}</h1>
        {!fixedDates && (
          <div className="hidden @4xl:block">
            <RangeLinks range={range} hrefFor={rangeHref} className="inline-flex" />
          </div>
        )}
      </div>
      <div className="mb-5">
        <Showing
          account={account}
          range={range}
          tab={tab}
          info={info}
          campaignHref={info ? adsHref({ ...nav, tab, scope: { campaignId: info.campaignId } }) : ''}
          wholeAccount={wholeAccount}
        />
        <Unresolved asked={asked || mistyped} readable={asked} resolved={info !== null} failed={!result.ok} requested={requested} wholeAccount={wholeAccount} />
      </div>

      <div className={`mb-5 grid items-start gap-3 @4xl:hidden ${fixedDates ? 'grid-cols-1' : 'grid-cols-2'}`}>
        <JumpSelect
          label="Report"
          value={adsHref({ ...nav, tab })}
          options={ADS_TABS.map(option => ({
            label: off(option) ? `${TAB_LABEL[option]} (not available for ${account.name})` : count[option] === undefined ? TAB_LABEL[option] : `${TAB_LABEL[option]} (${whole(count[option])})`,
            href: adsHref({ ...nav, tab: option }),
            disabled: off(option),
          }))}
        />
        {!fixedDates && <RangeSelect range={range} hrefFor={rangeHref} />}
      </div>

      <nav aria-label="Reports for this account" className="mb-5 hidden gap-x-6 overflow-x-auto border-b border-[#1e1e2e] @4xl:flex">
        {ADS_TABS.map(option => {
          const active = option === tab
          const total = count[option]
          if (off(option)) {
            return (
              <span key={option} className={`-mb-px inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 border-transparent px-1 text-sm ${MUTED}`}>
                <span className="line-through decoration-[#6b6b8a]">{TAB_LABEL[option]}</span>
                <span>not available</span>
                <span className="sr-only">for {account.name}, which has no Google Analytics connection here</span>
              </span>
            )
          }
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
        {result.ok && !independent && <ReportTab report={result.data} tab={tab} nav={nav} series={series} />}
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

/** One line under the heading: which report, of what, for when. Narrowed, it ends with the one way back to the whole account. */
function Showing({ account, range, tab, info, campaignHref, wholeAccount }: { account: AdsAccountRef; range: AdsRange; tab: AdsTab; info: AdsScopeInfo | null; campaignHref: string; wholeAccount: string }) {
  const dated = tab !== 'changes'
  return (
    <p className={`mt-1 max-w-[85ch] text-sm leading-6 ${MUTED}`}>
      {SHOWING[tab]}
      {info === null && (tab === 'changes' ? ' across the whole account' : ', across the whole account')}
      {info !== null && info.adGroupName === null && `${dated ? ',' : ''} in this ${info.channel} campaign`}
      {info !== null && info.adGroupName !== null && (
        <>{dated ? ',' : ''} in this ad group of <Link href={campaignHref} className={STEP}>{info.campaignName}</Link></>
      )}
      {dated ? `, for ${RANGE_WORDS[range]}. ` : '. The dates chosen on the other reports do not apply here. '}
      {info !== null && `${account.name}, `}Google Ads account <span className="whitespace-nowrap">{customerId(account.customerId)}</span>{dated ? `, in ${account.currency}` : ''}.
      {info !== null && <> <Link href={wholeAccount} className={STEP}>Show the whole account</Link></>}
    </p>
  )
}

/** For an address whose campaign or ad group could not be shown: says so, with the way out where there is one. */
function Unresolved({ asked, readable, resolved, failed, requested, wholeAccount }: { asked: boolean; /** False when the address value was not an id at all. */ readable: boolean; resolved: boolean; failed: boolean; requested: AdsScope; wholeAccount: string }) {
  if (!asked || resolved) return null
  const line = 'mt-3 max-w-prose text-sm leading-6'
  if (failed) {
    return readable ? (
      <p className={`${line} ${TEXT}`}>
        Narrowed to one {requested.adGroupId ? 'ad group' : 'campaign'}. <Link href={wholeAccount} className={STEP}>Show the whole account</Link>
      </p>
    ) : null
  }
  return <p className={`${line} ${MUTED}`}>The campaign or ad group in the address is not in this account for these dates, so this is the whole account.</p>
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
    <div className={`${PANEL} px-5 py-5`}>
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

/** The two graphs side by side, or one line saying why there are none. */
function Graphs({ series, report, nav }: { series: AdsResult<AdsSeries | null> | undefined; report: AdsAccountReport; nav: AdsNav }) {
  const info = report.scope
  if (!series) return null
  if (!series.ok) {
    return <p className={`max-w-prose text-sm ${MUTED}`}><span className={`font-semibold ${TONE.bad}`}>The graphs could not be read.</span> {series.error} The figures and the campaigns below are not affected.</p>
  }
  if (series.data === null) {
    return (
      <p className={`max-w-prose text-sm ${MUTED}`}>
        No graphs here: spend and results by day are kept for a whole account or one campaign, not for an ad group.
        {info && <> <Link href={adsHref({ ...nav, tab: 'summary', scope: { campaignId: info.campaignId } })} className={STEP}>See the graphs for {info.campaignName}</Link></>}
      </p>
    )
  }
  const { days, title, outcomeKind } = series.data
  return (
    <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-2">
      <div className={`${PANEL} min-w-0 px-5 py-4`}>
        <SpendChart days={days} currency={report.account.currency} title={title} />
      </div>
      <div className={`${PANEL} min-w-0 px-5 py-4`}>
        <OutcomeChart days={days} kind={outcomeKind} title={title} />
      </div>
    </div>
  )
}

function ReportTab({ report, tab, nav, series }: { report: AdsAccountReport; tab: AdsTab; nav: AdsNav; series: AdsResult<AdsSeries | null> | undefined }) {
  const { account } = report
  const currency = account.currency
  const campaignIdByAdGroup = Object.fromEntries(report.adGroups.filter(group => group.status !== 'REMOVED' && group.takesKeywords).map(group => [group.id, group.campaignId]))

  return (
    <EditProvider account={{ key: account.key, name: account.name, customerId: account.customerId, currency }} nav={nav}>
      {tab === 'summary' && (
        <div className="flex flex-col gap-5">
          <Totals report={report} />
          <Graphs series={series} report={report} nav={nav} />
          <div className="mt-3">
            <CampaignsTable campaigns={report.campaigns} adGroups={report.adGroups} currency={currency} nav={nav} />
          </div>
        </div>
      )}
      {tab === 'search-terms' && (
        <>
          <SpendToReview terms={report.searchTerms} currency={currency} campaignIdByAdGroup={campaignIdByAdGroup} nav={nav} range={report.range} />
          <SearchTermsTable terms={report.searchTerms} currency={currency} campaignIdByAdGroup={campaignIdByAdGroup} nav={nav} />
        </>
      )}
      {tab === 'keywords' && <KeywordsTable keywords={report.keywords} adGroups={report.adGroups} currency={currency} nav={nav} />}
      {tab === 'ads' && <AdCards ads={report.ads} currency={currency} nav={nav} campaignIdByAdGroup={Object.fromEntries(report.adGroups.map(group => [group.id, group.campaignId]))} />}
      {tab === 'pages' && <LandingPagesTable pages={report.landingPages} currency={currency} nav={nav} />}
    </EditProvider>
  )
}
