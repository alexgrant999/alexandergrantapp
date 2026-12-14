import Link from 'next/link'
import { ADS_TABS, type AdsAccountRef, type AdsAccountReport, type AdsChangeRow, type AdsRange, type AdsResult, type AdsTab, type AdsVisitors } from '@/types/ads'
import { AdCards } from './AdCards'
import { CampaignsTable } from './CampaignsTable'
import { ChangesTable } from './ChangesTable'
import { EditProvider } from './EditFlow'
import { KeywordsTable } from './KeywordsTable'
import { LandingPagesTable } from './LandingPagesTable'
import { SearchTermsTable } from './SearchTermsTable'
import { VisitorsView } from './VisitorsView'
import { RANGE_WORDS, customerId, whole } from './format'
import { EmptyPanel, ErrorPanel, FOCUS, Freshness, LINK, METRIC_HEADS, MUTED, RangeSwitcher, TEXT, metricValues } from './ui'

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

interface Props {
  account: AdsAccountRef
  range: AdsRange
  tab: AdsTab
  result: AdsResult<AdsAccountReport>
  /** Fetched by the page only when its tab is the one showing. */
  visitors?: AdsResult<AdsVisitors>
  changes?: AdsResult<AdsChangeRow[]>
}

export function AccountView({ account, range, tab, result, visitors, changes }: Props) {
  const base = `/dashboard/ads/${account.key}`

  return (
    <div className="@container p-4 lg:p-8">
      <nav aria-label="Breadcrumb" className="mb-2">
        <ol className={`flex flex-wrap items-center gap-x-2 text-sm ${MUTED}`}>
          <li>
            <Link href={`/dashboard/ads?range=${range}`} className={`inline-flex min-h-11 items-center ${LINK}`}>Ads</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className={TEXT}>{account.name}</li>
        </ol>
      </nav>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={`text-2xl font-bold ${TEXT}`}>{account.name}</h1>
          <p className={`mt-1 text-sm ${MUTED}`}>Google Ads account {customerId(account.customerId)}. Figures are for {RANGE_WORDS[range]}, in {account.currency}.</p>
        </div>
        <RangeSwitcher range={range} hrefFor={option => `${base}?range=${option}&tab=${tab}`} />
      </div>

      {result.ok ? (
        <Report report={result.data} base={base} range={range} tab={tab} visitors={visitors} changes={changes} />
      ) : (
        <ErrorPanel error={result.error} />
      )}
    </div>
  )
}

function Report({ report, base, range, tab, visitors, changes }: { report: AdsAccountReport; base: string; range: AdsRange; tab: AdsTab } & Pick<Props, 'visitors' | 'changes'>) {
  const { account } = report
  const currency = account.currency
  const totals = metricValues(report.totals, currency)
  const count = counts(report)
  const campaignIdByAdGroup = Object.fromEntries(report.adGroups.filter(group => group.status !== 'REMOVED' && group.takesKeywords).map(group => [group.id, group.campaignId]))

  return (
    <>
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-[#1e1e2e] bg-[#1e1e2e] @3xs:grid-cols-2 @md:grid-cols-3 @5xl:grid-cols-6">
        {METRIC_HEADS.map((head, i) => (
          <div key={head} className="bg-[#16161f] px-5 py-4">
            <dt className={`text-sm ${MUTED}`}>{head === 'Cost' ? 'Spent' : head}</dt>
            <dd className={`mt-1 text-xl font-bold tabular-nums ${TEXT}`}>{totals[i]}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4">
        <Freshness fetchedAt={report.fetchedAt} />
      </div>

      <nav aria-label="Parts of this account" className="mt-6 mb-5 flex gap-x-6 overflow-x-auto border-b border-[#1e1e2e]">
        {ADS_TABS.map(option => {
          const active = option === tab
          const total = count[option]
          return (
            <Link
              key={option}
              href={`${base}?range=${range}&tab=${option}`}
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

      <section aria-labelledby="ads-tab-title">
        <h2 id="ads-tab-title" className="sr-only">{TAB_LABEL[tab]}</h2>
        <EditProvider account={{ key: account.key, name: account.name, customerId: account.customerId }}>
          {tab === 'campaigns' && <CampaignsTable campaigns={report.campaigns} adGroups={report.adGroups} currency={currency} />}
          {tab === 'search-terms' && <SearchTermsTable terms={report.searchTerms} currency={currency} campaignIdByAdGroup={campaignIdByAdGroup} />}
          {tab === 'keywords' && <KeywordsTable keywords={report.keywords} adGroups={report.adGroups} currency={currency} />}
          {tab === 'ads' && <AdCards ads={report.ads} currency={currency} />}
          {tab === 'pages' && <LandingPagesTable pages={report.landingPages} currency={currency} />}
        </EditProvider>
        {tab === 'visitors' && visitors && (
          visitors.ok ? <VisitorsView visitors={visitors.data} /> : <EmptyPanel title="Visitor figures are not available">{visitors.error}</EmptyPanel>
        )}
        {tab === 'changes' && changes && (
          changes.ok ? <ChangesTable changes={changes.data} /> : <EmptyPanel title="The list of changes could not be read">{changes.error}</EmptyPanel>
        )}
      </section>
    </>
  )
}
