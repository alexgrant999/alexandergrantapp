import Link from 'next/link'
import { ADS_RANGES, type AdsMetrics, type AdsRange, type AdsStatus } from '@/types/ads'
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

export type Tone = 'good' | 'bad' | 'waiting' | 'plain'
export const TONE: Record<Tone, string> = {
  good: 'text-[#3ecf8e]',
  bad: 'text-[#e07a7a]',
  waiting: 'text-[#d9b87a]',
  plain: MUTED,
}

export const STATUS_WORD: Record<AdsStatus, string> = { ENABLED: 'On', PAUSED: 'Paused', REMOVED: 'Removed' }

export const METRIC_HEADS = ['Cost', 'Clicks', 'Cost per click', 'Times shown', 'Click rate', 'Conversions', 'Conversion value'] as const

export function metricValues(metrics: AdsMetrics, currency: string): string[] {
  return [
    money(metrics.cost, currency),
    whole(metrics.clicks),
    money(metrics.avgCpc, currency),
    whole(metrics.impressions),
    percent(metrics.ctr),
    onePlace(metrics.conversions),
    money(metrics.conversionValue, currency),
  ]
}

export function MetricHeads() {
  return (
    <>
      {METRIC_HEADS.map(head => <th key={head} scope="col" className={TH_NUM}>{head}</th>)}
    </>
  )
}

export function MetricCells({ metrics, currency, quiet = false }: { metrics: AdsMetrics; currency: string; quiet?: boolean }) {
  return (
    <>
      {metricValues(metrics, currency).map((value, i) => (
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
      <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>Nothing in Google Ads has changed. Refresh to try again.</p>
      <div className="mt-5">
        <RefreshButton />
      </div>
    </div>
  )
}

export function RangeSwitcher({ range, hrefFor }: { range: AdsRange; hrefFor: (range: AdsRange) => string }) {
  return (
    <nav aria-label="Date range" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-[#1e1e2e] bg-[#16161f] p-1">
      {ADS_RANGES.map(option => {
        const active = option === range
        return (
          <Link
            key={option}
            href={hrefFor(option)}
            aria-current={active ? 'true' : undefined}
            className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-4 text-sm transition-colors ${FOCUS} ${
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

export function Freshness({ fetchedAt }: { fetchedAt: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className={`text-sm ${MUTED}`} aria-live="polite">Read from Google Ads {when(fetchedAt)}, New York time.</p>
      <RefreshButton />
    </div>
  )
}
