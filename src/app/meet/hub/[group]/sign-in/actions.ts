'use server'

import { cookies, headers } from 'next/headers'
import { after } from 'next/server'
import { botCheck } from '@/lib/services/booking'
import { redeemSignInToken, requestSignIn } from '@/lib/services/meetup-auth'
import { groupSlugSchema, requestSignInSchema, signInTokenSchema } from '@/lib/validators/meetup-hub'

/** The same shape as the poll page's RespondState. */
export type FormState = { status: 'idle' | 'saved' | 'error'; message?: string; at?: number }

// One answer for every address, member or not, sent, rate limited or failed, so the form never says who is on the list.
const SENT = 'If that address belongs to a member, a sign-in link is on its way.'

export async function requestSignInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = requestSignInSchema.safeParse({
    group: formData.get('group'),
    email: formData.get('email'),
    website: formData.get('website') ?? '',
    startedAt: formData.get('startedAt'),
  })
  if (!parsed.success) {
    const onEmail = parsed.error.issues.some(i => i.path[0] === 'email')
    return { status: 'error', message: onEmail ? 'Please check the email address.' : 'Please refresh the page and try again.', at: Date.now() }
  }

  const check = botCheck(parsed.data, Date.now())
  if (check === 'bot') return { status: 'saved', message: SENT, at: Date.now() }
  if (check === 'too_fast') return { status: 'error', message: 'That was quick. Please press the button again.', at: Date.now() }
  if (check === 'stale') return { status: 'error', message: 'This page has been open a while. Please refresh it and try again.', at: Date.now() }

  const h = await headers()
  const ip = h.get('x-vercel-forwarded-for')?.trim() || h.get('x-real-ip')?.trim() || h.get('x-forwarded-for')?.split(',').at(-1)?.trim() || null
  try {
    await requestSignIn(parsed.data, { ip, defer: after })
  } catch (err) {
    // Still the same answer: an error that only a member's address could cause would give the address away.
    console.error('[hub] sign in request failed', err)
  }
  return { status: 'saved', message: SENT, at: Date.now() }
}

/**
 * The button on the emailed link's page. The page itself (a GET) only checks the token,
 * so a mail scanner opening the link cannot use it up. This claims it and sets the member cookie.
 */
export async function redeemSignInAction(group: string, token: string): Promise<{ ok: boolean; error?: string }> {
  if (!groupSlugSchema.safeParse(group).success || !signInTokenSchema.safeParse(token).success) return { ok: false, error: 'expired' }
  let result: Awaited<ReturnType<typeof redeemSignInToken>>
  try {
    result = await redeemSignInToken(group, token)
  } catch (err) {
    console.error('[hub] redeeming a sign in link failed', err)
    return { ok: false, error: 'failed' }
  }
  if (!result.ok) return { ok: false, error: 'expired' }

  const jar = await cookies()
  jar.set(result.cookie.name, result.cookie.value, result.cookie.options)
  return { ok: true }
}
