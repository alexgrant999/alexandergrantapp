import type { AdsAdRow } from '@/types/ads'
import { EditButton } from './EditFlow'
import { bareUrl } from './format'
import { EmptyPanel, LABEL, LINK, METRIC_HEADS, MUTED, PANEL, STATUS_WORD, TEXT, TONE, metricValues } from './ui'

function approvalTone(approval: string): string {
  if (approval === 'Approved') return TONE.good
  return approval === 'Disapproved' ? TONE.bad : TONE.waiting
}

function strengthTone(strength: string): string {
  if (strength === 'Excellent' || strength === 'Good') return TONE.good
  return strength === 'Poor' ? TONE.bad : TONE.waiting
}

export function AdCards({ ads, currency }: { ads: AdsAdRow[]; currency: string }) {
  if (ads.length === 0) {
    return (
      <EmptyPanel title="No ads to show">
        That is normal for Performance Max, which builds its ads from a pool of text and pictures and does not list them one by one. Search ads show here once they are switched on or have been shown in this range.
      </EmptyPanel>
    )
  }

  return (
    <ul className="grid grid-cols-1 gap-5 @5xl:grid-cols-2">
      {ads.map(ad => <AdCard key={ad.id} ad={ad} currency={currency} />)}
    </ul>
  )
}

function AdCard({ ad, currency }: { ad: AdsAdRow; currency: string }) {
  const live = ad.status === 'ENABLED'
  const copy = live ? TEXT : MUTED
  const values = metricValues(ad.metrics, currency)

  return (
    <li className={`${PANEL} flex min-w-0 flex-col break-words`}>
      <div className="border-b border-[#1e1e2e] px-6 py-4">
        <h3 className={`text-sm ${live ? `font-semibold ${TEXT}` : MUTED}`}>
          Ad in {ad.adGroupName}
          <span className={`font-normal ${MUTED}`}>, {ad.campaignName}</span>
        </h3>
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
          <span className={live ? TONE.good : MUTED}>{STATUS_WORD[ad.status]}</span>
          <span className={approvalTone(ad.approval)}>{ad.approval}</span>
          {ad.strength && <span className={strengthTone(ad.strength)}>Ad strength: {ad.strength}</span>}
        </p>
      </div>

      <div className="flex-1 px-6 py-5">
        <h4 className={LABEL}>Headlines</h4>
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
            <ul className="mt-2 max-w-prose">
              {ad.descriptions.map((description, i) => (
                <li key={`${i}:${description}`} className={`py-1 text-sm ${copy}`}>{description}</li>
              ))}
            </ul>
          </>
        )}

        <h4 className={`mt-5 ${LABEL}`}>Sends people to</h4>
        {ad.finalUrl && /^https?:\/\//.test(ad.finalUrl) ? (
          <a href={ad.finalUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center break-all text-sm ${LINK}`}>
            {bareUrl(ad.finalUrl)}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <p className={`mt-2 text-sm ${MUTED}`}>{ad.finalUrl ?? 'No page set on this ad.'}</p>
        )}
        {ad.status !== 'REMOVED' && ad.urlEditable && (
          <div className="-ml-2">
            <EditButton intent={{ kind: 'setAdFinalUrl', adGroupId: ad.adGroupId, adId: ad.id, adGroupName: ad.adGroupName, finalUrl: ad.finalUrl ?? '' }}>
              Change landing page<span className="sr-only"> for the ad in {ad.adGroupName}</span>
            </EditButton>
          </div>
        )}
      </div>

      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-b-2xl border-t border-[#1e1e2e] bg-[#1e1e2e] @3xs:grid-cols-2 @md:grid-cols-3">
        {METRIC_HEADS.map((head, i) => (
          <div key={head} className="bg-[#16161f] px-6 py-3">
            <dt className={`text-xs ${MUTED}`}>{head}</dt>
            <dd className={`mt-0.5 text-sm font-medium tabular-nums ${copy}`}>{values[i]}</dd>
          </div>
        ))}
      </dl>
    </li>
  )
}
