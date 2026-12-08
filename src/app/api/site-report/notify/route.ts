import { NextResponse } from 'next/server'
import { clientIp } from '@/lib/services/public-limit'
import { isLeadConfigured } from '@/lib/services/site-report'
import { emailReportWhenReady, LEAD_ERRORS, type LeadOutcome } from '@/lib/services/site-report-leads'
import { isHoneypotFilled, LEAD_INVALID, parseSiteReportNotify } from '@/lib/validators/site-report'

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
    case 'no_run':
      return fail(LEAD_ERRORS.no_run, 410)
    case 'no_report':
      return fail(LEAD_ERRORS.no_report, 410)
    case 'send_failed':
      return fail(LEAD_ERRORS.unavailable, 503)
  }
}

/**
 * A visitor leaving their email while the report is still being written. The report goes to them
 * when it is ready, even if they close the tab. Sent at once when it is already there.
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
  const parsed = parseSiteReportNotify(body)
  if (!parsed.ok) return fail(parsed.error, 400)
  const { clientRef, ...lead } = parsed.data
  if (!clientRef) return fail(LEAD_ERRORS.no_run, 410)
  if (!isLeadConfigured()) return fail(LEAD_ERRORS.unavailable, 503)

  try {
    return answer(await emailReportWhenReady(clientIp(request.headers), lead, clientRef))
  } catch (err) {
    console.error('[site-report-notify] request failed', err)
    return fail(LEAD_ERRORS.unavailable, 503)
  }
}
