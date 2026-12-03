'use server'

import { cookies } from 'next/headers'
import { memberCookieName, memberCookieOptions } from '@/lib/services/meetup-auth'
import { groupSlugSchema } from '@/lib/validators/meetup-hub'

/** Ends this device's session for the group. The caller reloads the page with a full page load. */
export async function signOutAction(group: string): Promise<void> {
  const parsed = groupSlugSchema.safeParse(group)
  if (!parsed.success || !/^[a-z0-9-]+$/.test(parsed.data)) return
  const jar = await cookies()
  jar.delete({ name: memberCookieName(parsed.data), path: memberCookieOptions().path })
}
