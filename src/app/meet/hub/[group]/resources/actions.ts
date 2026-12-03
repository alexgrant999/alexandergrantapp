'use server'

import { revalidatePath } from 'next/cache'
import { currentViewer } from '@/lib/services/meetup-auth'
import { getGroup, MeetupInputError } from '@/lib/services/meetup-hub'
import { removeResource, saveResource } from '@/lib/services/meetup-resources'
import { groupSlugSchema, meetupIdSchema, resourceSchema } from '@/lib/validators/meetup-hub'
import type { FormState } from '../sign-in/actions'

const TRY_AGAIN = 'That did not save. Please try again.'

export async function saveResourceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resourceSchema.safeParse({
    group: formData.get('group'),
    id: formData.get('id') ?? '',
    name: formData.get('name'),
    url: formData.get('url') ?? '',
    layer: formData.get('layer'),
    summary: formData.get('summary'),
    stack: formData.get('stack') ?? '',
  })
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0]?.message ?? TRY_AGAIN, at: Date.now() }
  try {
    const group = await getGroup(parsed.data.group)
    if (!group) return { status: 'error', message: TRY_AGAIN, at: Date.now() }
    await saveResource(group.id, await currentViewer(group.id), parsed.data)
    revalidatePath(`/meet/hub/${group.slug}/resources`)
    return { status: 'saved', message: parsed.data.id ? 'Saved.' : `${parsed.data.name} is on the list.`, at: Date.now() }
  } catch (err) {
    if (err instanceof MeetupInputError) return { status: 'error', message: err.message, at: Date.now() }
    console.error('[hub] saving a resource failed', err)
    return { status: 'error', message: TRY_AGAIN, at: Date.now() }
  }
}

export async function removeResourceAction(group: string, id: string): Promise<{ ok: boolean; message?: string }> {
  const slug = groupSlugSchema.safeParse(group)
  const rid = meetupIdSchema.safeParse(id)
  if (!slug.success || !rid.success) return { ok: false, message: TRY_AGAIN }
  try {
    const found = await getGroup(slug.data)
    if (!found) return { ok: false, message: TRY_AGAIN }
    await removeResource(found.id, await currentViewer(found.id), rid.data)
    revalidatePath(`/meet/hub/${found.slug}/resources`)
    return { ok: true }
  } catch (err) {
    if (err instanceof MeetupInputError) return { ok: false, message: err.message }
    console.error('[hub] removing a resource failed', err)
    return { ok: false, message: TRY_AGAIN }
  }
}
