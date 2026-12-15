'use client'
import { ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { Fragment, useRef, useState, useTransition } from 'react'
import type { AdsBoardCampaign, AdsRange, AdsResult, AdsSeries, AdsVerdict } from '@/types/ads'
import { EditProvider } from './EditFlow'
import { ManagePanel } from './ManagePanel'
import { money, whole } from './format'
import { adsHref } from './params'
import { SortHead, compareBy, sortRows, useSort, type SortValue } from './sort'
import { EmptyPanel, FIELD, FOCUS, MUTED, NAME_LINK, ROW, STICKY, TD, TD_NUM, TEXT, TH, TONE, TablePanel, type Tone } from './ui'

// The order the list opens in: what needs a decision first.
const VERDICTS: { key: AdsVerdict; label: string; tone: Tone }[] = [
  { key: 'not-working', label: 'Not working', tone: 'bad' },
  { key: 'too-early', label: 'Too early to tell', tone: 'waiting' },
  { key: 'working', label: 'Working', tone: 'good' },
  { key: 'not-running', label: 'Not running', tone: 'plain' },
]
const RANK = Object.fromEntries(VERDICTS.map((verdict, index) => [verdict.key, index])) as Record<AdsVerdict, number>

type SortKey = 'name' | 'verdict' | 'cost' | 'outcome' | 'rate' | 'budget'

/** Cost per booked call, or purchase value per dollar spent. Null when there is nothing to divide. */
function rate(row: AdsBoardCampaign): number | null {
  const { kind, count, value } = row.outcome
  const { cost } = row.campaign.metrics
  if (kind === 'calls') return count ? cost / count : null
  return value !== null && cost > 0 ? value / cost : null
}

const VALUES: Record<SortKey, (row: AdsBoardCampaign) => SortValue> = {
  name: row => row.campaign.name,
  verdict: row => RANK[row.verdict],
  cost: row => row.campaign.metrics.cost,
  outcome: row => row.outcome.count,
  rate,
  budget: row => row.campaign.dailyBudget,
}

const idOf = (row: AdsBoardCampaign) => `${row.account.key}-${row.campaign.id}`

// The name column stays put at every width, narrow on a phone so two figures still fit beside it.
const NAME = `${STICKY} bg-[#16161f] shadow-[1px_0_0_#1e1e2e]`
const NAME_WIDTH = 'min-w-[9.5rem] max-w-[11rem] break-words md:min-w-[14rem] md:max-w-[24rem]'
// From md up Manage stays at the right edge. A phone has no room for two pinned columns.
const PINNED_RIGHT = 'md:sticky md:right-0 md:z-10 bg-[#16161f] md:shadow-[-1px_0_0_#1e1e2e]'

/** Reads one campaign's days for the Manage panel. A server action, handed down from the page. */
export type SeriesLoader = (accountKey: string, range: AdsRange, campaignId: string) => Promise<AdsResult<AdsSeries | null>>

export function CampaignBoard({ campaigns, range, loadSeries }: { campaigns: AdsBoardCampaign[]; range: AdsRange; /** Without it the panel points to the campaign's summary for its graphs. */ loadSeries?: SeriesLoader }) {
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState<AdsVerdict | null>(null)
  const { sort, toggle } = useSort<SortKey>({ key: 'verdict', dir: 'asc' })
  // The open panel remembers the dates it was opened under, so choosing other dates closes it rather than showing stale days.
  const [open, setOpen] = useState<{ id: string; range: AdsRange } | null>(null)
  const [series, setSeries] = useState<{ id: string; result: AdsResult<AdsSeries | null> } | null>(null)
  const asked = useRef('')
  const [, startTransition] = useTransition()

  const openId = open && open.range === range ? open.id : null
  const openRow = campaigns.find(row => idOf(row) === openId) ?? null

  const words = query.trim().toLowerCase()
  const found = words ? campaigns.filter(row => `${row.campaign.name} ${row.account.name}`.toLowerCase().includes(words)) : campaigns
  const count = (verdict: AdsVerdict) => found.filter(row => row.verdict === verdict).length
  // The open campaign keeps its row even when a change has just moved it out of the chosen verdict.
  const listed = found.filter(row => only === null || row.verdict === only || idOf(row) === openId)
  // Most spend first inside whatever the column groups together, so the default reads worst and costliest first.
  const bySpend = sortRows(listed, { key: 'cost', dir: 'desc' }, VALUES)
  const rows = [...bySpend].sort(compareBy(VALUES[sort.key], sort.dir))

  const kinds = new Set(campaigns.map(row => row.outcome.kind))
  const rateHead = kinds.size > 1 ? 'Cost per call, or value per $1 spent' : kinds.has('calls') ? 'Cost per call' : 'Purchase value per $1 spent'

  function close() {
    const id = openId
    setOpen(null)
    if (id) [...document.querySelectorAll<HTMLElement>(`[data-manage="${id}"]`)].find(button => button.offsetParent !== null)?.focus()
  }

  function manage(row: AdsBoardCampaign) {
    const id = idOf(row)
    if (id === openId) return setOpen(null)
    setOpen({ id, range })
    setSeries(null)
    asked.current = id
    if (!loadSeries) return
    startTransition(async () => {
      const result = await loadSeries(row.account.key, range, row.campaign.id)
      if (asked.current === id) setSeries({ id, result })
    })
  }

  function narrow(change: () => void) {
    setOpen(null)
    change()
  }

  if (campaigns.length === 0) {
    return <EmptyPanel title="No campaigns to show">Nothing has been set up in Google Ads for this selection yet. Campaigns appear here as soon as they exist, switched on or not.</EmptyPanel>
  }

  const head = { sort, onSort: toggle }
  const filtered = words !== '' || only !== null

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-x-6 gap-y-3">
        <label className="flex w-full flex-col gap-1.5 @2xl:w-64">
          <span className={`text-sm font-medium ${TEXT}`}>Find a campaign</span>
          <input type="search" value={query} onChange={event => narrow(() => setQuery(event.target.value))} autoComplete="off" className={`${FIELD} w-full`} />
        </label>
        <div role="group" aria-label="Show only one verdict" className="grid w-full grid-cols-2 gap-2 @2xl:flex @2xl:w-auto @2xl:flex-wrap">
          {VERDICTS.map(verdict => {
            const pressed = only === verdict.key
            return (
              <button
                key={verdict.key}
                type="button"
                aria-pressed={pressed}
                onClick={() => narrow(() => setOnly(pressed ? null : verdict.key))}
                className={`inline-flex min-h-11 cursor-pointer items-baseline gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${FOCUS} ${
                  pressed ? 'border-[#8b85ff] bg-[#6c63ff]/20' : 'border-[#2a2a3c] bg-[#16161f] hover:bg-[#1e1e2e]'
                }`}
              >
                <span className={`font-semibold tabular-nums ${TEXT}`}>{whole(count(verdict.key))}</span>
                <span className={TONE[verdict.tone]}>{verdict.label}</span>
              </button>
            )
          })}
        </div>
        <div className="flex min-h-11 flex-wrap items-center gap-x-4 @4xl:ml-auto">
          <p className={`text-sm ${MUTED}`} aria-live="polite">
            {filtered ? `${whole(listed.length)} of ${whole(campaigns.length)} campaigns` : `${whole(campaigns.length)} ${campaigns.length === 1 ? 'campaign' : 'campaigns'}`}
            {only ? `, ${VERDICTS[RANK[only]].label.toLowerCase()} only` : ''}
          </p>
          {filtered && (
            <button
              type="button"
              onClick={() => narrow(() => {
                setQuery('')
                setOnly(null)
              })}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg px-1 text-sm text-[#8b85ff] underline-offset-4 hover:underline ${FOCUS}`}
            >
              Show all campaigns
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyPanel title="No campaign matches">Nothing fits that search and verdict together. Clear one of them to see more.</EmptyPanel>
      ) : (
        // One edit dialog for the list, pointed at the open campaign's account. It sits above the rows so a receipt outlives a row that moves.
        <EditProvider
          account={(openRow ?? campaigns[0]).account}
          nav={{ accountKey: (openRow ?? campaigns[0]).account.key, range, scope: openRow ? { campaignId: openRow.campaign.id, adGroupId: null } : null }}
        >
          <div className="@container">
            <TablePanel label="Every campaign, with a verdict on each">
              <thead>
                <tr className="border-b border-[#1e1e2e]">
                  <SortHead label="Campaign" sortKey="name" {...head} className={NAME} />
                  <SortHead label="Verdict, last 30 complete days" sortKey="verdict" {...head} />
                  <SortHead label="Spent" sortKey="cost" numeric {...head} />
                  <SortHead label="Results" sortKey="outcome" numeric {...head} />
                  <SortHead label={rateHead} sortKey="rate" numeric {...head} />
                  <SortHead label="Daily budget" sortKey="budget" numeric {...head} />
                  <th scope="col" className={`hidden md:table-cell ${TH} ${PINNED_RIGHT}`}><span className="sr-only">Manage</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => {
                  const { account, campaign, outcome } = row
                  const id = idOf(row)
                  const isOpen = id === openId
                  const verdict = VERDICTS[RANK[row.verdict]]
                  const figure = row.verdict === 'not-running' ? MUTED : TEXT
                  const perUnit = rate(row)
                  // On a phone Manage sits under the name, which stays in view. From md up it has its own pinned column.
                  const manageButton = (show: string) => (
                    <button
                      type="button"
                      data-manage={id}
                      aria-expanded={isOpen}
                      aria-controls={`manage-panel-${id}`}
                      onClick={() => manage(row)}
                      className={`${show} min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm text-[#8b85ff] underline-offset-4 hover:underline ${FOCUS}`}
                    >
                      Manage<span className="sr-only"> {campaign.name}</span>
                      <ChevronDown size={14} aria-hidden="true" className={isOpen ? 'rotate-180' : ''} />
                    </button>
                  )
                  return (
                    <Fragment key={id}>
                      <tr className={isOpen ? 'border-b border-transparent' : ROW}>
                        <th scope="row" className={`${TD} ${NAME} ${NAME_WIDTH} text-left font-normal`}>
                          <Link
                            href={adsHref({ accountKey: account.key, range, tab: 'summary', scope: { campaignId: campaign.id } })}
                            className={`inline-block ${NAME_LINK} ${row.verdict === 'not-running' ? MUTED : `font-semibold ${TEXT}`}`}
                          >
                            {campaign.name}
                          </Link>
                          <span className={`mt-0.5 block ${MUTED}`}>{account.name}</span>
                          {manageButton('-mb-3 -ml-2 inline-flex md:hidden')}
                        </th>
                        <td className={`${TD} min-w-[12rem] max-w-[20rem]`}>
                          <span className={`block font-semibold ${TONE[verdict.tone]}`}>{verdict.label}</span>
                          <span className={`block ${MUTED}`}>{row.reason}</span>
                        </td>
                        <td className={`${TD_NUM} ${figure}`}>{money(campaign.metrics.cost, account.currency)}</td>
                        <td className={`${TD_NUM} ${figure}`}>
                          {outcome.count === null ? (
                            <span className={TONE.bad}>Could not be read</span>
                          ) : (
                            `${whole(outcome.count)} ${outcome.kind === 'calls' ? (outcome.count === 1 ? 'call' : 'calls') : outcome.count === 1 ? 'purchase' : 'purchases'}`
                          )}
                          {outcome.kind === 'purchases' && outcome.value !== null && <span className={`block ${MUTED}`}>{money(outcome.value, account.currency)} in value</span>}
                        </td>
                        <td className={`${TD_NUM} ${figure}`}>
                          {perUnit === null ? <span className={MUTED}>-</span> : `${money(perUnit, account.currency)} ${outcome.kind === 'calls' ? 'a call' : 'per $1'}`}
                        </td>
                        <td className={`${TD_NUM} ${figure}`}>{money(campaign.dailyBudget, account.currency)}</td>
                        <td className={`hidden px-1 py-0 align-top whitespace-nowrap md:table-cell ${PINNED_RIGHT}`}>
                          {manageButton('hidden md:inline-flex')}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr id={`manage-panel-${id}`} className={`${ROW} bg-[#13131a]`}>
                          <td colSpan={7} className="p-0">
                            {/* As wide as the list's own box, so it stays whole while the figures scroll sideways under it. */}
                            <div className="sticky left-0 w-[calc(100cqw-2px)] px-4 py-5 @3xl:px-6">
                              <ManagePanel row={row} range={range} series={!loadSeries ? 'elsewhere' : series?.id === id ? series.result : 'reading'} onClose={close} />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </TablePanel>
          </div>
        </EditProvider>
      )}
    </div>
  )
}
