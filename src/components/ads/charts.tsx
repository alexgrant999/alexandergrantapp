import type { AdsDailyPoint, AdsOutcomeKind } from '@/types/ads'

// Contract for the two graphs, written by the lead. ads-ui-board fills these in (hand-built SVG, no
// chart library) and may add optional props. The names and the required props stay as they are,
// because the account pages import them too.

/** Spend by day as one line. Today is drawn apart from the finished days. Carries a values table for keyboard and screen reader use. */
export function SpendChart(_props: { days: AdsDailyPoint[]; currency: string; title: string }) {
  return null
}

/** Booked calls or purchases by day as bars, on the same days as SpendChart so the two line up when stacked. Says so plainly when the outcomes could not be read. */
export function OutcomeChart(_props: { days: AdsDailyPoint[]; kind: AdsOutcomeKind; title: string }) {
  return null
}
