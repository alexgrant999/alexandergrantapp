'use server'

import { after } from 'next/server'
import {
  attachRecapImage,
  deleteRecapItem,
  removeRecapImage,
  reorderRecapItems,
  saveRecap,
  saveRecapItem,
  setRecapPublished,
} from '@/lib/services/meetup-recap'
import {
  meetupIdSchema,
  publishRecapSchema,
  RECAP_IMAGE_MAX_BYTES,
  RECAP_IMAGE_TYPES,
  recapItemSchema,
  recapSchema,
  reorderRecapItemsSchema,
} from '@/lib/validators/meetup-hub'
import { FAILED, run as runHost, type ActionResult } from '@/app/dashboard/meetups/host-run'

const PATHS = ['/dashboard/meetups/[id]/recap', '/meet/[slug]/recap']

const IMAGE_TYPES: readonly string[] = RECAP_IMAGE_TYPES

const FIELD_ERRORS: Record<string, string> = {
  summary: 'Keep the summary under 2,000 characters.',
  attendees: 'Each person who came needs a name, and a note under 80 characters.',
  title: 'Every item needs a title, up to 120 characters.',
  body: 'Keep the text under 1,200 characters.',
  links: 'Each link needs a label and an address starting with http or https. Three at most.',
  minutes: 'Minutes is a whole number from 1 to 240.',
  caption: 'Keep the caption under 160 characters.',
}

function invalid(issues: { path: PropertyKey[] }[]): ActionResult {
  const field = String(issues[0]?.path[0] ?? '')
  return { ok: false, error: FIELD_ERRORS[field] ?? FAILED.error }
}

const run = (task: () => Promise<ActionResult | void>) => runHost(task, PATHS)

export async function saveRecapAction(input: unknown): Promise<ActionResult> {
  return run(async () => {
    const parsed = recapSchema.safeParse(input)
    if (!parsed.success) return invalid(parsed.error.issues)
    const { id } = await saveRecap(parsed.data)
    return { ok: true, id }
  })
}

export async function saveRecapItemAction(input: unknown): Promise<ActionResult> {
  return run(async () => {
    const parsed = recapItemSchema.safeParse(input)
    if (!parsed.success) return invalid(parsed.error.issues)
    const { id } = await saveRecapItem(parsed.data)
    return { ok: true, id }
  })
}

export async function deleteRecapItemAction(recapId: string, itemId: string): Promise<ActionResult> {
  return run(async () => {
    const recap = meetupIdSchema.safeParse(recapId)
    const id = meetupIdSchema.safeParse(itemId)
    if (!recap.success || !id.success) return FAILED
    await deleteRecapItem(id.data, recap.data)
  })
}

export async function reorderRecapItemsAction(recapId: string, orderedIds: string[]): Promise<ActionResult> {
  return run(async () => {
    const parsed = reorderRecapItemsSchema.safeParse({ recapId, orderedIds })
    if (!parsed.success) return FAILED
    await reorderRecapItems(parsed.data.recapId, parsed.data.orderedIds)
  })
}

export async function uploadRecapImageAction(itemId: string, formData: FormData): Promise<ActionResult> {
  return run(async () => {
    const id = meetupIdSchema.safeParse(itemId)
    const file = formData.get('file')
    if (!id.success || !(file instanceof File)) return FAILED
    if (!IMAGE_TYPES.includes(file.type)) return { ok: false, error: 'Use a JPEG, PNG or WebP file.' }
    if (file.size === 0) return { ok: false, error: 'That file is empty. Pick the cropped screenshot again.' }
    if (file.size > RECAP_IMAGE_MAX_BYTES) return { ok: false, error: 'That file is over 2 MB. Save it smaller and try again.' }
    await attachRecapImage(id.data, { bytes: new Uint8Array(await file.arrayBuffer()), contentType: file.type })
  })
}

export async function removeRecapImageAction(itemId: string): Promise<ActionResult> {
  return run(async () => {
    const id = meetupIdSchema.safeParse(itemId)
    if (!id.success) return FAILED
    await removeRecapImage(id.data)
  })
}

export async function setRecapPublishedAction(recapId: string, input: unknown): Promise<ActionResult> {
  return run(async () => {
    const id = meetupIdSchema.safeParse(recapId)
    const parsed = publishRecapSchema.safeParse(input)
    if (!id.success || !parsed.success) return FAILED
    const result = await setRecapPublished(id.data, parsed.data, { defer: after })
    if (result.ok) return
    return {
      ok: false,
      error: result.error === 'unchecked'
        ? 'Some items still need your tick. Tick each one, then publish.'
        : 'Tick “Everyone shown in it has agreed” before a public recap goes up.',
    }
  })
}
