'use client'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import type { AdsDailyPoint, AdsOutcomeKind } from '@/types/ads'
import { money, whole } from './format'
import { FOCUS, MUTED, TEXT, TONE } from './ui'

// The two graphs. The marks are SVG stretched to whatever width the column has, with strokes that keep
// their pixel width. Everything that must not stretch (axis words, dots, the hover band) is HTML laid
// over the plot at percentages, so nothing is measured in the browser and the server draws the same thing.
// Both graphs share one grid, a 2.75rem gutter and then the plot, so their days line up when stacked.

// One hue for both graphs: the dashboard's violet, 6 to 1 on the panel. Green, amber and red stay for verdicts.
const MARK = '#8b85ff'
const GRID = 'grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-2'

const SHORT_DAY = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const LONG_DAY = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })

function dayWords(ymd: string, format: Intl.DateTimeFormat): string {
  const date = new Date(`${ymd}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? ymd : format.format(date)
}

const NOUN: Record<AdsOutcomeKind, { one: string; many: string; heading: string }> = {
  calls: { one: 'booked call', many: 'booked calls', heading: 'Booked calls by day' },
  purchases: { one: 'purchase', many: 'purchases', heading: 'Purchases by day, as Google reports them' },
}

function counted(count: number, kind: AdsOutcomeKind): string {
  return `${whole(count)} ${count === 1 ? NOUN[kind].one : NOUN[kind].many}`
}

/** A round number at or above the largest value, so the axis reads 0, half, top. Counts get an even top so the half is whole. */
function axisTop(max: number, counts: boolean): number {
  if (max <= 0) return counts ? 2 : 1
  const power = 10 ** Math.floor(Math.log10(max))
  for (const step of [1, 2, 4, 5, 6, 8, 10]) {
    const top = step * power
    if (top >= max && (!counts || top % 2 === 0)) return top
  }
  return 10 * power
}

function axisMoney(amount: number, currency: string): string {
  const rounded = Math.round(amount * 100) / 100
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: rounded >= 10000 ? 'compact' : 'standard',
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rounded)
}

function dayAt(event: React.PointerEvent<HTMLDivElement>, count: number): number {
  const box = event.currentTarget.getBoundingClientRect()
  return Math.min(count - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * count)))
}

/** The gutter with its tick words, then the plot: grid lines, the band under the pointer, the SVG marks and anything laid over them. */
function Plot({
  count,
  top,
  tick,
  height,
  half,
  active,
  onActive,
  message,
  over,
  children,
}: {
  count: number
  top: number
  tick: (value: number) => string
  /** A Tailwind height class for the plot. */
  height: string
  /** Whether there is room for a tick halfway up. */
  half: boolean
  active: number | null
  onActive: (index: number | null) => void
  /** Said in the middle of the plot when there is nothing to draw. */
  message?: string
  over?: React.ReactNode
  children: React.ReactNode
}) {
  const ticks = half ? [top, top / 2, 0] : [top, 0]
  return (
    <div className={GRID}>
      <div className={`relative ${height}`} aria-hidden="true">
        {ticks.map(value => (
          <span key={value} className={`absolute right-0 -translate-y-1/2 text-xs tabular-nums whitespace-nowrap ${MUTED}`} style={{ top: `${(1 - value / top) * 100}%` }}>
            {tick(value)}
          </span>
        ))}
      </div>
      <div
        className={`relative touch-pan-y ${height}`}
        onPointerMove={event => onActive(dayAt(event, count))}
        onPointerDown={event => onActive(dayAt(event, count))}
        onPointerLeave={() => onActive(null)}
      >
        {ticks.map(value => (
          <div key={value} className={`absolute inset-x-0 h-px ${value === 0 ? 'bg-[#45455e]' : 'bg-[#262636]'}`} style={{ top: `${(1 - value / top) * 100}%` }} />
        ))}
        {active !== null && <div className="absolute inset-y-0 bg-[#e8e8f0]/10" style={{ left: `${(active / count) * 100}%`, width: `${100 / count}%` }} />}
        <svg viewBox={`0 0 ${count} 100`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
          {children}
        </svg>
        {over}
        {message && (
          <p className={`absolute inset-x-0 top-1/2 -translate-y-1/2 px-2 text-center text-sm ${MUTED}`}>{message}</p>
        )}
      </div>
    </div>
  )
}

/** First, middle and last day under the plot. The last one says Today when that day is not over. */
function DayAxis({ days }: { days: AdsDailyPoint[] }) {
  const last = days.length - 1
  const middle = Math.floor(last / 2)
  const word = (index: number) => (days[index].partial ? 'Today' : dayWords(days[index].date, SHORT_DAY))
  return (
    <div className={GRID} aria-hidden="true">
      <span />
      <div className={`relative mt-1.5 h-4 text-xs whitespace-nowrap ${MUTED}`}>
        <span className="absolute left-0">{word(0)}</span>
        {last >= 4 && <span className="absolute -translate-x-1/2" style={{ left: `${((middle + 0.5) / days.length) * 100}%` }}>{word(middle)}</span>}
        {last >= 1 && <span className="absolute right-0">{word(last)}</span>}
      </div>
    </div>
  )
}

/** The same figures as the graph, for a keyboard, a screen reader, or anyone who wants the exact number. */
function ValuesTable({ label, heads, days, cells }: { label: string; heads: string[]; days: AdsDailyPoint[]; cells: (day: AdsDailyPoint, index: number) => string[] }) {
  return (
    <details className="group">
      <summary className={`inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-lg text-sm text-[#8b85ff] underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden ${FOCUS}`}>
        Show these figures as a table
        <ChevronDown size={14} aria-hidden="true" className="group-open:rotate-180" />
      </summary>
      <div role="region" aria-label={label} tabIndex={0} className={`max-h-64 overflow-auto rounded-lg border border-[#1e1e2e] ${FOCUS}`}>
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr className="border-b border-[#1e1e2e]">
              <th scope="col" className={`sticky top-0 bg-[#16161f] px-3 py-2 text-left font-medium ${MUTED}`}>Day</th>
              {heads.map(head => <th key={head} scope="col" className={`sticky top-0 bg-[#16161f] px-3 py-2 text-right font-medium ${MUTED}`}>{head}</th>)}
            </tr>
          </thead>
          <tbody>
            {days.map((day, index) => (
              <tr key={day.date} className="border-b border-[#1e1e2e] last:border-0">
                <th scope="row" className={`px-3 py-2 text-left font-normal whitespace-nowrap ${TEXT}`}>
                  {dayWords(day.date, LONG_DAY)}{day.partial ? ', today so far' : ''}
                </th>
                {cells(day, index).map((cell, column) => <td key={heads[column]} className={`px-3 py-2 text-right tabular-nums ${TEXT}`}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

function Caption({ heading, title, readout }: { heading: string; title: string; readout?: string }) {
  return (
    <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
      <span className="min-w-0">
        <span className={`text-sm font-semibold ${TEXT}`}>{heading}</span> <span className={`text-sm ${MUTED}`}>{title}</span>
      </span>
      {readout && <span className={`text-sm tabular-nums ${TEXT}`}>{readout}</span>}
    </figcaption>
  )
}

function Nothing({ heading, title }: { heading: string; title: string }) {
  return (
    <figure className="min-w-0">
      <Caption heading={heading} title={title} />
      <p className={`mt-3 text-sm ${MUTED}`}>There are no days to draw yet.</p>
    </figure>
  )
}

/** Spend by day as one line. Today is drawn apart from the finished days. Carries a values table for keyboard and screen reader use. */
export function SpendChart({ days, currency, title, compact = false }: { days: AdsDailyPoint[]; currency: string; title: string; /** A shorter plot, for the all-campaigns screen and the Manage panel. */ compact?: boolean }) {
  const [active, setActive] = useState<number | null>(null)
  if (days.length === 0) return <Nothing heading="Spend by day" title={title} />

  const total = days.reduce((sum, day) => sum + day.cost, 0)
  const top = axisTop(Math.max(...days.map(day => day.cost)), false)
  const x = (index: number) => index + 0.5
  const y = (cost: number) => 100 - (cost / top) * 100
  const done = days.flatMap((day, index) => (day.partial ? [] : [{ index, cost: day.cost }]))
  const today = days.findIndex(day => day.partial)
  const line = done.map(point => `${x(point.index)},${y(point.cost)}`).join(' ')
  const lastDone = done.at(-1)
  const shown = active === null ? null : days[active]
  const readout = shown ? `${dayWords(shown.date, LONG_DAY)}: ${money(shown.cost, currency)}${shown.partial ? ' so far' : ''}` : `${money(total, currency)} in all`
  const dot = (index: number, hollow: boolean) => (
    <span
      key={`${index}-${hollow}`}
      className={`absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${hollow ? 'border-[#8b85ff] bg-[#16161f]' : 'border-[#16161f] bg-[#8b85ff]'}`}
      style={{ left: `${(x(index) / days.length) * 100}%`, top: `${y(days[index].cost)}%` }}
    />
  )

  return (
    <figure className="min-w-0">
      <Caption heading="Spend by day" title={title} readout={readout} />
      <div className="mt-4">
        <Plot
          count={days.length}
          top={top}
          tick={value => axisMoney(value, currency)}
          height={compact ? 'h-32' : 'h-44'}
          half
          active={active}
          onActive={setActive}
          message={total === 0 ? 'Nothing was spent on these days' : undefined}
          over={
            <>
              {done.length === 1 && dot(done[0].index, false)}
              {today >= 0 && dot(today, true)}
              {active !== null && active !== today && dot(active, false)}
            </>
          }
        >
          {done.length > 1 && (
            <>
              <polygon points={`${x(done[0].index)},100 ${line} ${x(done[done.length - 1].index)},100`} fill={MARK} fillOpacity={0.12} />
              <polyline points={line} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
          {today >= 0 && lastDone && (
            <line x1={x(lastDone.index)} y1={y(lastDone.cost)} x2={x(today)} y2={y(days[today].cost)} stroke={MARK} strokeWidth={2} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
          )}
        </Plot>
        <DayAxis days={days} />
      </div>
      <ValuesTable label={`Spend by day, ${title}`} heads={['Spend']} days={days} cells={day => [money(day.cost, currency)]} />
    </figure>
  )
}

/** One row of bars: whose results they are, what kind, and the days. */
export interface OutcomeRow {
  /** Whose results these are, for example the account name. */
  name: string
  kind: AdsOutcomeKind
  days: AdsDailyPoint[]
}

/**
 * Results by day for more than one account: one row of bars each, on the same days, each with its own
 * scale and its own name. The rows are never added together. Every row must carry the same days.
 */
export function OutcomeRowsChart({ rows, title, compact = false }: { rows: OutcomeRow[]; title: string; compact?: boolean }) {
  return <OutcomeFigure rows={rows} heading="Results by day" title={title} compact={compact} named />
}

/** Booked calls or purchases by day as bars, on the same days as SpendChart so the two line up when stacked. Says so plainly when the outcomes could not be read. */
export function OutcomeChart({ days, kind, title, compact = false }: { days: AdsDailyPoint[]; kind: AdsOutcomeKind; title: string; /** A shorter plot, for the all-campaigns screen and the Manage panel. */ compact?: boolean }) {
  return <OutcomeFigure rows={[{ name: '', kind, days }]} heading={NOUN[kind].heading} title={title} compact={compact} named={false} />
}

function OutcomeFigure({ rows, heading, title, compact, named }: { rows: OutcomeRow[]; heading: string; title: string; compact: boolean; named: boolean }) {
  const [active, setActive] = useState<number | null>(null)
  const days = rows[0]?.days ?? []
  if (days.length === 0) return <Nothing heading={heading} title={title} />

  const several = rows.length > 1
  const height = several ? (compact ? 'h-11' : 'h-20') : compact ? 'h-32' : 'h-44'
  // A bar takes most of its day, and never more than a fortieth of the plot, so seven days do not become seven slabs.
  const width = Math.min(0.7, days.length * 0.025)
  const rowLabel = (row: OutcomeRow) => {
    const words = row.kind === 'calls' ? 'Booked calls' : 'Purchases, as Google reports them'
    return row.name ? `${words}, ${row.name}` : words
  }
  const readoutFor = (row: OutcomeRow) => {
    const read = row.days.filter(day => day.outcomes !== null)
    if (read.length === 0) return ''
    if (active === null) return `${counted(read.reduce((sum, day) => sum + (day.outcomes ?? 0), 0), row.kind)} in all`
    const day = row.days[active]
    const value = day.outcomes === null ? 'could not be read' : `${counted(day.outcomes, row.kind)}${day.partial ? ' so far' : ''}`
    return named ? value : `${dayWords(day.date, LONG_DAY)}: ${value}`
  }

  return (
    <figure className="min-w-0">
      <Caption heading={heading} title={title} readout={named ? (active === null ? undefined : dayWords(days[active].date, LONG_DAY)) : readoutFor(rows[0])} />
      <div className={`flex flex-col ${named ? 'mt-2 gap-3' : 'mt-4'}`}>
        {rows.map(row => {
          const unread = row.days.filter(day => day.outcomes === null).length
          const allUnread = unread === row.days.length
          const most = Math.max(0, ...row.days.map(day => day.outcomes ?? 0))
          const top = axisTop(most, true)
          return (
            <div key={`${row.name}-${row.kind}`}>
              {named && (
                <p className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                  <span className={MUTED}>{rowLabel(row)}</span>
                  <span className={`tabular-nums ${TEXT}`}>{readoutFor(row)}</span>
                </p>
              )}
              {allUnread ? (
                <p className={`flex items-center text-sm ${height} ${TONE.bad}`}>
                  {row.kind === 'calls' ? 'Booked calls' : 'Purchases'} could not be read for these days, so there is nothing to draw. Spend is not affected.
                </p>
              ) : (
                <Plot
                  count={row.days.length}
                  top={top}
                  tick={whole}
                  height={height}
                  half={!several}
                  active={active}
                  onActive={setActive}
                  message={most === 0 ? `No ${NOUN[row.kind].many} on these days` : undefined}
                >
                  {row.days.map((day, index) => {
                    if (!day.outcomes) return null
                    const tall = (day.outcomes / top) * 100
                    const bar = { x: index + 0.5 - width / 2, y: 100 - tall, width, height: tall }
                    return day.partial ? (
                      <rect key={day.date} {...bar} fill={MARK} fillOpacity={0.25} stroke={MARK} strokeWidth={1.5} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
                    ) : (
                      <rect key={day.date} {...bar} fill={MARK} />
                    )
                  })}
                </Plot>
              )}
              {!allUnread && unread > 0 && (
                <p className={`mt-1 text-sm ${TONE.bad}`}>
                  {unread === 1 ? 'One day' : `${whole(unread)} days`} could not be read and {unread === 1 ? 'is' : 'are'} left blank.
                </p>
              )}
            </div>
          )
        })}
        <div className={named ? '-mt-3' : ''}>
          <DayAxis days={days} />
        </div>
      </div>
      <ValuesTable
        label={`${heading}, ${title}`}
        heads={rows.map(row => (named ? rowLabel(row) : row.kind === 'calls' ? 'Booked calls' : 'Purchases'))}
        days={days}
        cells={(_, index) => rows.map(row => {
          const outcomes = row.days[index]?.outcomes
          return outcomes === null || outcomes === undefined ? 'Could not be read' : whole(outcomes)
        })}
      />
    </figure>
  )
}
