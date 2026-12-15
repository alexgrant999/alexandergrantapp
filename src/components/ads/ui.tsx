import Link from 'next/link'
import { ADS_RANGES, type AdsMetrics, type AdsRange, type AdsStatus } from '@/types/ads'
import { JumpSelect } from './JumpSelect'
import { RefreshButton } from './RefreshButton'
import { RANGE_LABEL, money, onePlace, percent, when, whole } from './format'

// The dashboard's own palette. Secondary text is #c8c8d8 and links #8b85ff, as on the Leads page:
// #6b6b8a and #6c63ff read under 4.5 to 1 on these panels.
export const TEXT = 'text-[#e8e8f0]'
export const MUTED = 'text-[#c8c8d8]'
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff]'
export const LINK = `text-[#8b85ff] underline-offset-4 hover:underline rounded ${FOCUS}`
export const PANEL = 'bg-[#16161f] border border-[#1e1e2e] rounded-2xl'
export const FIELD = `min-h-11 rounded-lg border border-[#6b6b8a] bg-[#13131a] px-3.5 text-sm ${TEXT} ${FOCUS}`
export const LABEL = `text-xs font-medium uppercase tracking-wider ${MUTED}`

export const TH = `px-3 py-3 text-left align-bottom ${LABEL}`
export const TH_NUM = `px-3 py-3 text-right align-bottom ${LABEL}`
export const TD = 'px-3 py-3 text-sm align-top'
export const TD_NUM = `${TD} text-right tabular-nums whitespace-nowrap`
export const ROW = 'border-b border-[#1e1e2e] last:border-0'
// From md up the name column stays put while the figures scroll under it.
export const FIRST = 'md:sticky md:left-0 md:z-10'
// The same at every width, for a name column kept narrow on phones.
export const STICKY = 'sticky left-0 z-10'
// A campaign or ad group name that opens it. It keeps the row's own colour so a column of names stays quiet,
// and the after: box makes the tap target 44px tall inside a py-3 cell without making the row taller.
export const NAME_LINK = `relative rounded underline decoration-[#6b6b8a] underline-offset-4 hover:text-[#8b85ff] hover:decoration-[#8b85ff] after:absolute after:inset-x-0 after:-inset-y-3.5 ${FOCUS}`

export type Tone = 'good' | 'bad' | 'waiting' | 'plain'
export const TONE: Record<Tone, string> = {
  good: 'text-[#3ecf8e]',
  bad: 'text-[#e07a7a]',
  waiting: 'text-[#d9b87a]',
  plain: MUTED,
}

export const STATUS_WORD: Record<AdsStatus, string> = { ENABLED: 'On', PAUSED: 'Paused', REMOVED: 'Removed' }

// Money and what came of it first, then how the clicks got there. Every table uses this order.
export const METRIC_HEADS = ['Cost', 'Clicks', 'Conversions', 'Conversion value', 'Cost per click', 'Times shown', 'Click rate'] as const

export function metricValues(metrics: AdsMetrics, currency: string): string[] {
  return [
    money(metrics.cost, currency),
    whole(metrics.clicks),
    onePlace(metrics.conversions),
    money(metrics.conversionValue, currency),
    money(metrics.avgCpc, currency),
    whole(metrics.impressions),
    percent(metrics.ctr),
  ]
}

/** The same seven columns, in the same order, for tables whose headings sort. */
export const METRIC_COLUMNS = [
  { key: 'cost', label: 'Cost', value: (m: AdsMetrics) => m.cost },
  { key: 'clicks', label: 'Clicks', value: (m: AdsMetrics) => m.clicks },
  { key: 'conversions', label: 'Conversions', value: (m: AdsMetrics) => m.conversions },
  { key: 'conversionValue', label: 'Conversion value', value: (m: AdsMetrics) => m.conversionValue },
  { key: 'avgCpc', label: 'Cost per click', value: (m: AdsMetrics) => m.avgCpc },
  { key: 'impressions', label: 'Times shown', value: (m: AdsMetrics) => m.impressions },
  { key: 'ctr', label: 'Click rate', value: (m: AdsMetrics) => m.ctr },
] as const
export type MetricKey = (typeof METRIC_COLUMNS)[number]['key']

/** What each metric column sorts on, for any row that carries metrics. Spread it into a table's sort values. */
export const metricSort: Record<MetricKey, (row: { metrics: AdsMetrics }) => number | null> = {
  cost: row => row.metrics.cost,
  clicks: row => row.metrics.clicks,
  avgCpc: row => row.metrics.avgCpc,
  impressions: row => row.metrics.impressions,
  ctr: row => row.metrics.ctr,
  conversions: row => row.metrics.conversions,
  conversionValue: row => row.metrics.conversionValue,
}

// Cost, clicks, conversions and their value show by default. The other three wait behind a table's "More figures" switch.
export const LEAD_METRICS = 4

export function metricColumns(more: boolean) {
  return more ? METRIC_COLUMNS : METRIC_COLUMNS.slice(0, LEAD_METRICS)
}

/** One per table, above it. The table holds the state, so it lasts while the report is open. */
export function MoreFiguresSwitch({ more, onChange }: { more: boolean; onChange: (more: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!more)}
      className={`inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded-lg border border-[#1e1e2e] px-4 text-sm transition-colors ${FOCUS} ${
        more ? `bg-[#6c63ff]/20 font-semibold ${TEXT}` : `bg-[#16161f] ${MUTED} hover:bg-[#1e1e2e] hover:text-[#e8e8f0]`
      }`}
    >
      {more ? 'Fewer figures' : 'More figures'}
      <span className="sr-only">: {more ? 'hide' : 'show'} cost per click, times shown and click rate</span>
    </button>
  )
}

export function MetricHeads() {
  return (
    <>
      {METRIC_HEADS.map(head => <th key={head} scope="col" className={TH_NUM}>{head}</th>)}
    </>
  )
}

export function MetricCells({ metrics, currency, quiet = false, more = true }: { metrics: AdsMetrics; currency: string; quiet?: boolean; more?: boolean }) {
  return (
    <>
      {metricValues(metrics, currency).slice(0, more ? undefined : LEAD_METRICS).map((value, i) => (
        <td key={METRIC_HEADS[i]} className={`${TD_NUM} ${quiet ? MUTED : TEXT}`}>{value}</td>
      ))}
    </>
  )
}

/** A real table inside a panel. Headers wrap before anything scrolls, then the panel scrolls sideways on its own. */
export function TablePanel({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={`${PANEL} overflow-hidden`}>
      <div role="region" aria-label={label} tabIndex={0} className={`relative overflow-x-auto ${FOCUS} focus-visible:ring-inset`}>
        <table className="w-full border-collapse">
          <caption className="sr-only">{label}</caption>
          {children}
        </table>
      </div>
    </div>
  )
}

export function EmptyPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={`${PANEL} px-6 py-12`}>
      <p className={`text-sm font-semibold ${TEXT}`}>{title}</p>
      <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>{children}</p>
    </div>
  )
}

/** The service's own sentence, shown as it came. It never carries a stack trace or a Google message. */
export function ErrorPanel({ error }: { error: string }) {
  return (
    <div className={`${PANEL} px-6 py-8`}>
      <p className={`text-sm font-semibold ${TONE.bad}`}>The figures could not be read</p>
      <p className={`mt-1 max-w-prose text-sm ${TEXT}`}>{error}</p>
      <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>Nothing in Google Ads has changed.</p>
      <div className="mt-5">
        <RefreshButton label="Try again" />
      </div>
    </div>
  )
}

/** The seven ranges as direct links. Wide screens only: on a phone it is a strip to hunt through sideways. */
export function RangeLinks({ range, hrefFor, className = '' }: { range: AdsRange; hrefFor: (range: AdsRange) => string; className?: string }) {
  return (
    <nav aria-label="Date range" className={`max-w-full gap-1 overflow-x-auto rounded-xl border border-[#1e1e2e] bg-[#16161f] p-1 ${className}`}>
      {ADS_RANGES.map(option => {
        const active = option === range
        return (
          <Link
            key={option}
            href={hrefFor(option)}
            aria-current={active ? 'true' : undefined}
            className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm transition-colors ${FOCUS} ${
              active ? `bg-[#6c63ff]/20 font-semibold ${TEXT}` : `${MUTED} hover:bg-[#1e1e2e] hover:text-[#e8e8f0]`
            }`}
          >
            {RANGE_LABEL[option]}
          </Link>
        )
      })}
    </nav>
  )
}

/** The same choice as one labelled menu, for narrow screens. */
export function RangeSelect({ range, hrefFor }: { range: AdsRange; hrefFor: (range: AdsRange) => string }) {
  return <JumpSelect label="Dates" value={hrefFor(range)} options={ADS_RANGES.map(option => ({ label: RANGE_LABEL[option], href: hrefFor(option) }))} />
}

/** A menu on a phone, direct links from 56rem of room. Needs an @container ancestor. */
export function RangeSwitcher({ range, hrefFor }: { range: AdsRange; hrefFor: (range: AdsRange) => string }) {
  return (
    <>
      <div className="w-full @4xl:hidden">
        <RangeSelect range={range} hrefFor={hrefFor} />
      </div>
      <RangeLinks range={range} hrefFor={hrefFor} className="hidden @4xl:inline-flex" />
    </>
  )
}

export function Freshness({ fetchedAt }: { fetchedAt: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className={`text-sm ${MUTED}`} aria-live="polite">Read from Google Ads {when(fetchedAt)}, New York time.</p>
      <RefreshButton />
    </div>
  )
}
