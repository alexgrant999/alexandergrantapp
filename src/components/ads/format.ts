import type { AdsRange } from '@/types/ads'

const WHEN = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})
// End dates arrive as a calendar day with no time, so they are read and shown in UTC to stay on that day.
const DAY = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const ONE_PLACE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const PERCENT = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })

export const NONE = '-'

export function money(amount: number | null, currency: string): string {
  if (amount === null) return NONE
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)
}

export function whole(value: number): string {
  return WHOLE.format(value)
}

export function onePlace(value: number): string {
  return ONE_PLACE.format(value)
}

export function percent(value: number | null): string {
  return value === null ? NONE : PERCENT.format(value)
}

export function when(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? 'at an unknown time' : WHEN.format(date)
}

export function day(ymd: string): string {
  const date = new Date(`${ymd}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? ymd : DAY.format(date)
}

export function customerId(id: string): string {
  return id.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3')
}

export function bareUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
}

export const RANGE_LABEL: Record<AdsRange, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': '7 days',
  '30d': '30 days',
  month: 'This month',
  'last-month': 'Last month',
  all: 'Lifetime',
}

export const RANGE_WORDS: Record<AdsRange, string> = {
  today: 'today so far',
  yesterday: 'yesterday',
  '7d': 'the last 7 days',
  '30d': 'the last 30 days',
  month: 'this month so far',
  'last-month': 'last month',
  all: 'the whole life of the account',
}
