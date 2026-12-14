import Link from 'next/link'
import type { AdsRange, AdsSearchTermRow } from '@/types/ads'
import { EditButton } from './EditFlow'
import { RANGE_WORDS, money, whole } from './format'
import { adsHref, type AdsNav } from './params'
import { LINK, MUTED, NAME_LINK, PANEL, TEXT } from './ui'

/**
 * The searches that cost the most without a conversion, so the money most worth a look is on the
 * first screen. campaignIdByAdGroup follows the rule in SearchTermsTable: a row whose ad group is
 * not in it (Performance Max, YouTube) cannot be excluded from here.
 */
export function SpendToReview({
  terms,
  currency,
  campaignIdByAdGroup,
  nav,
  range,
}: {
  terms: AdsSearchTermRow[]
  currency: string
  campaignIdByAdGroup: Record<string, string>
  nav: AdsNav
  range: AdsRange
}) {
  if (terms.length === 0) return null

  const rows = terms
    .filter(row => row.state !== 'EXCLUDED' && row.metrics.conversions === 0 && row.metrics.cost > 0)
    .sort((a, b) => b.metrics.cost - a.metrics.cost || b.metrics.clicks - a.metrics.clicks)
    .slice(0, 5)
  const allSearches = adsHref({ ...nav, tab: 'search-terms' })

  return (
    <section aria-labelledby="spend-to-review" className={`${PANEL} mb-5 px-5 py-5`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="spend-to-review" className={`text-base font-semibold ${TEXT}`}>Spend to review</h2>
        <Link href={allSearches} className={`relative text-sm after:absolute after:inset-x-0 after:-inset-y-3 ${LINK}`}>
          See all {whole(terms.length)} searches
        </Link>
      </div>

      {rows.length === 0 ? (
        <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>Nothing to flag. No listed search spent money without a conversion {RANGE_WORDS[range]}.</p>
      ) : (
        <>
          <p className={`mt-1 max-w-prose text-sm ${MUTED}`}>
            The searches that cost the most {RANGE_WORDS[range]} without a conversion. One costly click is a reason to look, not proof the search is wrong.
          </p>
          <ul className="mt-3">
            {rows.map(row => {
              const campaignId = campaignIdByAdGroup[row.adGroupId]
              return (
                <li
                  key={`${row.campaignName}:${row.adGroupId}:${row.term}:${row.matchedKeyword ?? ''}`}
                  className="flex flex-wrap items-center gap-x-4 border-t border-[#1e1e2e] py-2 @2xl:gap-x-6"
                >
                  <div className="min-w-0 flex-1 basis-full py-1 @2xl:basis-64">
                    <p className={`break-words text-sm font-medium ${TEXT}`}>{row.term}</p>
                    <p className={`mt-0.5 break-words text-sm ${MUTED}`}>
                      {row.matchedKeyword === null ? 'Google does not say which keyword matched' : `Matched the keyword ${row.matchedKeyword}`}
                      {', in '}
                      {campaignId ? (
                        <Link href={adsHref({ ...nav, tab: 'keywords', scope: { adGroupId: row.adGroupId } })} className={NAME_LINK}>{row.adGroupName}</Link>
                      ) : (
                        row.adGroupName || row.campaignName
                      )}
                    </p>
                  </div>
                  <p className={`text-sm font-semibold tabular-nums whitespace-nowrap @2xl:order-2 @2xl:w-24 @2xl:text-right ${TEXT}`}>{money(row.metrics.cost, currency)}</p>
                  <p className={`text-sm tabular-nums whitespace-nowrap @2xl:order-1 @2xl:w-20 @2xl:text-right ${MUTED}`}>
                    {whole(row.metrics.clicks)} {row.metrics.clicks === 1 ? 'click' : 'clicks'}
                  </p>
                  <div className="ml-auto flex min-h-11 items-center justify-end @2xl:order-3 @2xl:ml-0 @2xl:w-44">
                    {campaignId ? (
                      <EditButton intent={{ kind: 'addNegative', adGroupId: row.adGroupId, adGroupName: row.adGroupName, campaignId, campaignName: row.campaignName, text: row.term }}>
                        Exclude<span className="sr-only">: {row.term}</span>
                      </EditButton>
                    ) : (
                      <span className={`text-sm ${MUTED}`}>Cannot be excluded here</span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <div className={`border-t border-[#1e1e2e] pt-3 ${rows.length === 0 ? 'mt-3' : ''}`}>
        <p className={`max-w-prose text-sm ${MUTED}`}>
          Drawn from up to 200 Search and 100 Performance Max searches, the ones with the most clicks. Google lists a search only once enough people have made it.
        </p>
      </div>
    </section>
  )
}
