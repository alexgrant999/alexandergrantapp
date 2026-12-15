'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { AdsAdRow } from '@/types/ads'
import { EditButton } from './EditFlow'
import { bareUrl, money, onePlace, percent, whole } from './format'
import { adsHref, type AdsNav } from './params'
import { compareBy, type SortDir, type SortValue } from './sort'
import { EmptyPanel, FIELD, FOCUS, LABEL, LINK, MUTED, NAME_LINK, PANEL, STATUS_WORD, TEXT, TONE } from './ui'

type SortKey = 'cost' | 'clicks' | 'conversions' | 'adGroup'

const SORTS: Record<SortKey, { label: string; dir: SortDir; value: (ad: AdsAdRow) => SortValue }> = {
  cost: { label: 'Most spent first', dir: 'desc', value: ad => ad.metrics.cost },
  clicks: { label: 'Most clicks first', dir: 'desc', value: ad => ad.metrics.clicks },
  conversions: { label: 'Most conversions first', dir: 'desc', value: ad => ad.metrics.conversions },
  adGroup: { label: 'Ad group, A to Z', dir: 'asc', value: ad => ad.adGroupName },
}

function approvalTone(approval: string): string {
  if (approval === 'Approved') return TONE.good
  return approval === 'Disapproved' ? TONE.bad : TONE.waiting
}

function strengthTone(strength: string): string {
  if (strength === 'Excellent' || strength === 'Good') return TONE.good
  return strength === 'Poor' ? TONE.bad : TONE.waiting
}

interface Props {
  ads: AdsAdRow[]
  currency: string
  nav: AdsNav
  /** Ad group id to campaign id, for every ad group. Campaign names are plain text without it. */
  campaignIdByAdGroup?: Record<string, string>
}

export function AdCards({ ads, currency, nav, campaignIdByAdGroup = {} }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('cost')

  if (ads.length === 0) {
    return (
      <EmptyPanel title="No ads to show">
        That is normal for Performance Max, which builds its ads from a pool of text and pictures and does not list them one by one. Search ads show here once they are switched on or have been shown in this range.
        {nav.range !== '30d' && nav.range !== 'all' && (
          <Link href={adsHref({ ...nav, range: '30d', tab: 'ads' })} className={`mt-2 flex min-h-11 w-fit items-center ${LINK}`}>See the last 30 days</Link>
        )}
      </EmptyPanel>
    )
  }

  const sorted = [...ads].sort(compareBy(SORTS[sortKey].value, SORTS[sortKey].dir))

  return (
    <div>
      {ads.length > 1 && (
        <label className="mb-4 flex w-fit flex-col gap-1.5">
          <span className={`text-sm font-medium ${TEXT}`}>Order the ads by</span>
          <select value={sortKey} onChange={event => setSortKey(event.target.value as SortKey)} className={`${FIELD} cursor-pointer pr-8`}>
            {(Object.keys(SORTS) as SortKey[]).map(key => <option key={key} value={key}>{SORTS[key].label}</option>)}
          </select>
        </label>
      )}
      <ul className="grid grid-cols-1 items-start gap-5 @5xl:grid-cols-2">
        {sorted.map(ad => <AdCard key={`${ad.adGroupId}:${ad.id}`} ad={ad} currency={currency} nav={nav} campaignId={campaignIdByAdGroup[ad.adGroupId]} />)}
      </ul>
    </div>
  )
}

function AdCard({ ad, currency, nav, campaignId }: { ad: AdsAdRow; currency: string; nav: AdsNav; campaignId: string | undefined }) {
  const live = ad.status === 'ENABLED'
  const copy = live ? TEXT : MUTED
  const lead = [
    ['Spent', money(ad.metrics.cost, currency)],
    ['Clicks', whole(ad.metrics.clicks)],
    ['Conversions', onePlace(ad.metrics.conversions)],
  ]
  const rest = [
    ['Conversion value', money(ad.metrics.conversionValue, currency)],
    ['Cost per click', money(ad.metrics.avgCpc, currency)],
    ['Times shown', whole(ad.metrics.impressions)],
    ['Click rate', percent(ad.metrics.ctr)],
  ]

  return (
    <li className={`${PANEL} min-w-0 break-words`}>
      <div className="px-5 pt-3 pb-4">
        <h3 className={`flex flex-wrap items-center gap-x-1.5 text-sm ${copy}`}>
          <span>Ad in</span>
          <Link href={adsHref({ ...nav, tab: 'ads', scope: { adGroupId: ad.adGroupId } })} className={`inline-flex min-h-11 items-center font-semibold after:hidden ${NAME_LINK}`}>{ad.adGroupName}</Link>
          <span className={MUTED}>in</span>
          {campaignId ? (
            <Link href={adsHref({ ...nav, tab: 'ads', scope: { campaignId } })} className={`inline-flex min-h-11 items-center font-normal after:hidden ${NAME_LINK} ${MUTED}`}>{ad.campaignName}</Link>
          ) : (
            <span className={`font-normal ${MUTED}`}>{ad.campaignName}</span>
          )}
        </h3>
        {/* The first headline, so two ads in one ad group can be told apart without opening them. */}
        {ad.headlines[0] && <p className={`truncate text-sm ${MUTED}`}>First headline: {ad.headlines[0].text}</p>}
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
          <span className={live ? TONE.good : MUTED}>{STATUS_WORD[ad.status]}</span>
          <span className={approvalTone(ad.approval)}>{ad.approval}</span>
          {ad.strength && <span className={strengthTone(ad.strength)}>Ad strength: {ad.strength}</span>}
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-px border-y border-[#1e1e2e] bg-[#1e1e2e]">
        {lead.map(([label, value]) => (
          <div key={label} className="min-w-0 bg-[#16161f] px-3 py-3 first:pl-5">
            <dt className={`text-xs ${MUTED}`}>{label}</dt>
            <dd className={`mt-0.5 text-base font-semibold tabular-nums @md:text-lg ${copy}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-x-2 px-5 pt-1">
        <span className={`text-sm ${MUTED}`}>Sends people to</span>
        {ad.finalUrl && /^https?:\/\//.test(ad.finalUrl) ? (
          <a href={ad.finalUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center break-all text-sm ${LINK}`}>
            {bareUrl(ad.finalUrl).split('?')[0]}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <span className={`inline-flex min-h-11 items-center text-sm ${copy}`}>{ad.finalUrl ?? 'no page yet'}</span>
        )}
        {ad.status !== 'REMOVED' && ad.urlEditable && (
          <EditButton intent={{ kind: 'setAdFinalUrl', adGroupId: ad.adGroupId, adId: ad.id, adGroupName: ad.adGroupName, finalUrl: ad.finalUrl ?? '' }}>
            Change ad destination<span className="sr-only"> for the ad in {ad.adGroupName}</span>
          </EditButton>
        )}
      </div>

      <details className="group px-5 pb-2">
        <summary className={`flex min-h-11 w-fit cursor-pointer items-center rounded-lg text-sm text-[#8b85ff] underline-offset-4 hover:underline ${FOCUS}`}>
          <span className="group-open:hidden">Details</span>
          <span className="hidden group-open:inline">Hide details</span>
          <span className="sr-only">: the other figures and the wording of the ad in {ad.adGroupName}</span>
        </summary>

        <dl className="mt-1 grid grid-cols-2 gap-x-6 gap-y-3 @md:grid-cols-4">
          {rest.map(([label, value]) => (
            <div key={label}>
              <dt className={`text-xs ${MUTED}`}>{label}</dt>
              <dd className={`mt-0.5 text-sm font-medium tabular-nums ${copy}`}>{value}</dd>
            </div>
          ))}
        </dl>

        <h4 className={`mt-5 ${LABEL}`}>Headlines</h4>
        {ad.headlines.length === 0 ? (
          <p className={`mt-2 text-sm ${MUTED}`}>This ad has no text headlines.</p>
        ) : (
          <ul className="mt-2 gap-x-8 @lg:columns-2">
            {ad.headlines.map((headline, i) => (
              <li key={`${i}:${headline.text}`} className={`break-inside-avoid py-1 text-sm ${copy}`}>
                <span className="font-medium">{headline.text}</span>
                {headline.pinned !== null && <span className={`block text-xs ${TONE.waiting}`}>Pinned to position {headline.pinned}</span>}
              </li>
            ))}
          </ul>
        )}

        {ad.descriptions.length > 0 && (
          <>
            <h4 className={`mt-5 ${LABEL}`}>Descriptions</h4>
            <ul className="mt-2 mb-3 max-w-prose">
              {ad.descriptions.map((description, i) => (
                <li key={`${i}:${description}`} className={`py-1 text-sm ${copy}`}>{description}</li>
              ))}
            </ul>
          </>
        )}
      </details>
    </li>
  )
}
