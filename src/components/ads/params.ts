import { adsRangeSchema, adsTabSchema } from '@/lib/validators/ads'
import type { AdsRange, AdsTab } from '@/types/ads'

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
