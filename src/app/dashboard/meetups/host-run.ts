import { revalidatePath } from 'next/cache'
import { hasSession } from '@/lib/auth/session'
import { GroupPollInputError } from '@/lib/services/group-poll'
import { MeetupInputError } from '@/lib/services/meetup-hub'

// A plain module, not 'use server': a server actions file can only export async functions, so the
// shared wrapper lives here and the hub's actions files import it. Mirrors run() in ./actions.ts.

export type ActionResult = { ok: boolean; error?: string; id?: string }

// Server actions are reachable by a direct POST from any path, so each one checks the session itself.
export const SIGNED_OUT: ActionResult = { ok: false, error: 'Your session has expired. Please sign in again.' }
export const FAILED: ActionResult = { ok: false, error: 'Something went wrong. Please try again.' }

/**
 * Runs one host action: session check, the task, then revalidates `paths` when it worked. A path with
 * a dynamic segment, like /meet/[slug]/recap, is revalidated as a page pattern. Input errors from the
 * services come back as their own message, anything else is logged and returns FAILED.
 */
export async function run(task: () => Promise<ActionResult | void>, paths: readonly string[]): Promise<ActionResult> {
  if (!(await hasSession())) return SIGNED_OUT
  try {
    const result = await task()
    if (result && !result.ok) return result
    for (const path of paths) {
      if (path.includes('[')) revalidatePath(path, 'page')
      else revalidatePath(path)
    }
    return result ?? { ok: true }
  } catch (err) {
    if (err instanceof MeetupInputError || err instanceof GroupPollInputError) return { ok: false, error: err.message }
    console.error('[meetups] action failed', err)
    return FAILED
  }
}
