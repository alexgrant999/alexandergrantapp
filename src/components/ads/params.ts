import { adsRangeSchema, adsScopeIdSchema, adsTabSchema } from '@/lib/validators/ads'
import type { AdsRange, AdsScope, AdsTab } from '@/types/ads'

type Param = string | string[] | undefined

function first(value: Param): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

// A mistyped range or tab in the address falls back to the default view, it is not an error page.
export function readRange(value: Param): AdsRange {
  const parsed = adsRangeSchema.safeParse(first(value))
  return parsed.success ? parsed.data : '7d'
}

export function readTab(value: Param): AdsTab {
  const parsed = adsTabSchema.safeParse(first(value))
  return parsed.success ? parsed.data : 'campaigns'
}

function readId(value: Param): string | null {
  const parsed = adsScopeIdSchema.safeParse(first(value))
  return parsed.success ? parsed.data : null
}

export function readScope(query: { campaign?: Param; group?: Param }): AdsScope {
  return { campaignId: readId(query.campaign), adGroupId: readId(query.group) }
}

/** What every table needs to link to a campaign or ad group: where it is, and what is selected now. */
export interface AdsNav {
  accountKey: string
  range: AdsRange
  /** The selection the links should keep, null for the whole account. */
  scope: AdsScope | null
}

/** The one place an Ads address is built, so the range, tab and selection survive every link. An ad group id wins over a campaign id. */
export function adsHref({ accountKey, range, tab, scope }: { accountKey: string; range: AdsRange; tab: AdsTab; scope?: Partial<AdsScope> | null }): string {
  const query = new URLSearchParams({ range, tab })
  if (scope?.adGroupId) query.set('group', scope.adGroupId)
  else if (scope?.campaignId) query.set('campaign', scope.campaignId)
  return `/dashboard/ads/${accountKey}?${query}`
}
