'use server'

import { revalidatePath } from 'next/cache'
import { hasSession } from '@/lib/auth/session'
import { getAdsSeries } from '@/lib/services/ads-board'
import { applyAdsEdit, previewAdsEdit } from '@/lib/services/ads-edit'
import { refreshAds } from '@/lib/services/ads-report'
import { adsAccountKeySchema, adsEditConfirmationSchema, adsEditSchema, adsRangeSchema, adsScopeIdSchema } from '@/lib/validators/ads'
import type { AdsEdit, AdsEditConfirmation, AdsEditPreview, AdsEditReceipt, AdsRange, AdsResult, AdsSeries } from '@/types/ads'

export type RefreshResult = { ok: boolean; error?: string }

// Server actions can be posted to directly, past the middleware on /dashboard, so each one checks the session itself.
const SIGNED_OUT = { ok: false as const, error: 'Your session has expired. Please sign in again.' }
const NOT_UNDERSTOOD = { ok: false as const, error: 'That change could not be read. Check what you typed and try again.' }

export async function refreshAdsAction(): Promise<RefreshResult> {
  if (!(await hasSession())) return SIGNED_OUT
  // Only when the cache was really dropped: revalidatePath on its own also discards the cached
  // Google reads made while rendering these pages, which would let every press through to Google.
  if (refreshAds()) revalidatePath('/dashboard/ads', 'layout')
  return { ok: true }
}

// The arguments come from the browser, so both are parsed again here whatever their types say.
function parse(key: string, edit: AdsEdit) {
  const parsedKey = adsAccountKeySchema.safeParse(key)
  const parsedEdit = adsEditSchema.safeParse(edit)
  return parsedKey.success && parsedEdit.success ? { key: parsedKey.data, edit: parsedEdit.data } : null
}

/** Asks Google what the edit would do. Applies nothing. */
export async function previewAdsEditAction(key: string, edit: AdsEdit): Promise<AdsResult<AdsEditPreview>> {
  if (!(await hasSession())) return SIGNED_OUT
  const input = parse(key, edit)
  if (!input) return NOT_UNDERSTOOD
  return previewAdsEdit(input.key, input.edit)
}

/** `confirmation` is what the preview showed (its `before`) and the word the person typed, when one was asked for. */
export async function applyAdsEditAction(key: string, edit: AdsEdit, confirmation: AdsEditConfirmation): Promise<AdsResult<AdsEditReceipt>> {
  if (!(await hasSession())) return SIGNED_OUT
  const input = parse(key, edit)
  const confirmed = adsEditConfirmationSchema.safeParse(confirmation)
  if (!input || !confirmed.success) return NOT_UNDERSTOOD
  const result = await applyAdsEdit(input.key, input.edit, confirmed.data)
  if (result.ok) {
    refreshAds()
    revalidatePath('/dashboard/ads', 'layout')
  }
  return result
}

/** One campaign's figures by day, for the graphs in its Manage panel. It reads the same cached entries the screen already loaded. */
export async function getAdsSeriesAction(key: string, range: AdsRange, campaignId: string): Promise<AdsResult<AdsSeries | null>> {
  if (!(await hasSession())) return SIGNED_OUT
  const parsedKey = adsAccountKeySchema.safeParse(key)
  const parsedId = adsScopeIdSchema.safeParse(campaignId)
  if (!parsedKey.success || !parsedId.success) return { ok: false, error: 'That campaign could not be read.' }
  return getAdsSeries(parsedKey.data, adsRangeSchema.parse(range), { campaignId: parsedId.data, adGroupId: null })
}
