import { NextResponse } from 'next/server'
import { deliverEnquiry } from '@/lib/services/enquiry'
import { checkAndRecord, clientIp } from '@/lib/services/public-limit'
import { ENQUIRY_INVALID, parseEnquiry } from '@/lib/validators/enquiry'
import { isHoneypotFilled } from '@/lib/validators/site-report'

const ERRORS = {
  rate_limited: 'You have sent a few questions already. Please try again later, or email alexandergrantapp@gmail.com.',
  paused: 'Questions are paused for today. Please email alexandergrantapp@gmail.com instead.',
  unavailable: 'Your question could not be sent just now. Please email alexandergrantapp@gmail.com instead.',
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

/** A visitor asking Alex a question by email. Saved first, then Alex is told. A notice that fails still reads as ok, since the question is in Leads. */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(ENQUIRY_INVALID, 400)
  }
  // A bot is told it worked, and nothing is saved or sent.
  if (isHoneypotFilled(body)) return NextResponse.json({ ok: true })
  const parsed = parseEnquiry(body)
  if (!parsed.ok) return fail(parsed.error, 400)

  const enquiry = parsed.data
  try {
    const limit = await checkAndRecord('enquiry', clientIp(request.headers), enquiry.question)
    if (!limit.ok) return limit.reason === 'paused' ? fail(ERRORS.paused, 503) : fail(ERRORS.rate_limited, 429)
    await deliverEnquiry(limit.id, enquiry)
  } catch (err) {
    console.error('[enquiry] not saved', err)
    return fail(ERRORS.unavailable, 503)
  }
  return NextResponse.json({ ok: true })
}
