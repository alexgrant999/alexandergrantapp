import { NextResponse } from 'next/server'
import { clientIp } from '@/lib/services/public-limit'
import { isLeadConfigured, verifyReturnedReport } from '@/lib/services/site-report'
import { emailReportNow, LEAD_ERRORS, type LeadOutcome } from '@/lib/services/site-report-leads'
import { isHoneypotFilled, LEAD_INVALID, parseSiteReportLeadRequest } from '@/lib/validators/site-report'

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

function answer(outcome: LeadOutcome) {
  switch (outcome) {
    case 'ok':
      return NextResponse.json({ ok: true })
    case 'rate_limited':
      return fail(LEAD_ERRORS.rate_limited, 429)
    case 'paused':
      return fail(LEAD_ERRORS.paused, 503)
    default:
      return fail(LEAD_ERRORS.unavailable, 503)
  }
}

/**
 * A visitor asking for their finished report by email. Sends it to the address they gave, and tells
 * Alex. The same report to the same address twice in a day is answered as sent without a second email.
 */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(LEAD_INVALID, 400)
  }
  // A bot is told it worked, and nothing is saved or sent.
  if (isHoneypotFilled(body)) return NextResponse.json({ ok: true })
  const parsed = parseSiteReportLeadRequest(body)
  if (!parsed.ok) return fail(parsed.error, 400)
  if (!isLeadConfigured()) return fail(LEAD_ERRORS.unavailable, 503)

  const report = verifyReturnedReport(body)
  if (!report) return fail(LEAD_ERRORS.expired, 410)

  const { ref, ...lead } = parsed.data
  try {
    return answer(await emailReportNow(clientIp(request.headers), lead, report, ref))
  } catch (err) {
    console.error('[site-report-lead] request failed', err)
    return fail(LEAD_ERRORS.unavailable, 503)
  }
}
