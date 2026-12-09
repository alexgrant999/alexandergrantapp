'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { hasSession } from '@/lib/auth/session'
import { resendLeadEmail } from '@/lib/services/site-report-leads'

type ActionResult = { ok: boolean; error?: string }

const leadIdSchema = z.string().regex(/^[a-z0-9]{10,40}$/)

// Server actions can be posted to directly, past the middleware on /dashboard, so the session is checked here.
export async function retryLeadEmailAction(leadId: string): Promise<ActionResult> {
  if (!(await hasSession())) return { ok: false, error: 'Your session has expired. Please sign in again.' }
  const parsed = leadIdSchema.safeParse(leadId)
  if (!parsed.success) return { ok: false, error: 'That request could not be found.' }

  let sent = false
  try {
    sent = (await resendLeadEmail(parsed.data)).ok
  } catch (err) {
    console.error('[leads] retry email failed', err)
  }
  revalidatePath('/dashboard/leads')
  revalidatePath(`/dashboard/leads/${parsed.data}`)
  return sent ? { ok: true } : { ok: false, error: 'The email did not go out. Try again in a minute.' }
}
