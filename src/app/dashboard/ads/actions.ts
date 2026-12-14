'use server'

import { revalidatePath } from 'next/cache'
import { hasSession } from '@/lib/auth/session'
import { applyAdsEdit, previewAdsEdit } from '@/lib/services/ads-edit'
import { refreshAds } from '@/lib/services/ads-report'
import { adsAccountKeySchema, adsEditSchema } from '@/lib/validators/ads'
import type { AdsEdit, AdsEditPreview, AdsEditReceipt, AdsResult } from '@/types/ads'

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

export async function applyAdsEditAction(key: string, edit: AdsEdit): Promise<AdsResult<AdsEditReceipt>> {
  if (!(await hasSession())) return SIGNED_OUT
  const input = parse(key, edit)
  if (!input) return NOT_UNDERSTOOD
  const result = await applyAdsEdit(input.key, input.edit)
  if (result.ok) {
    refreshAds()
    revalidatePath('/dashboard/ads', 'layout')
  }
  return result
}
