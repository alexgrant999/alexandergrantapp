import { NextResponse } from 'next/server'
import { checkAndRecord, clientIp } from '@/lib/services/public-limit'
import { isLeadConfigured, sendSiteReportLead } from '@/lib/services/site-report'
import { isHoneypotFilled, LEAD_INVALID, parseSiteReportLead } from '@/lib/validators/site-report'

const ERRORS = {
  rate_limited: 'You have sent a few requests already. Alex will reply to the ones he has.',
  paused: 'Requests are paused for today. Please email alexandergrantapp@gmail.com instead.',
  unavailable: 'Your request could not be sent just now. Please email alexandergrantapp@gmail.com instead.',
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

/** A visitor asking for the full report. Notifies Alex only; nothing is ever sent to the visitor's address. */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(LEAD_INVALID, 400)
  }
  // A bot is told it worked, and nothing is saved or sent.
  if (isHoneypotFilled(body)) return NextResponse.json({ ok: true })
  const parsed = parseSiteReportLead(body)
  if (!parsed.ok) return fail(parsed.error, 400)
  if (!isLeadConfigured()) return fail(ERRORS.unavailable, 503)

  const lead = parsed.data
  try {
    const limit = await checkAndRecord('site_report_lead', clientIp(request.headers), `${lead.url} from ${lead.name ? `${lead.name} ` : ''}<${lead.email}>`)
    if (!limit.ok) return limit.reason === 'paused' ? fail(ERRORS.paused, 503) : fail(ERRORS.rate_limited, 429)
  } catch (err) {
    console.error('[site-report-lead] limit check failed', err)
    return fail(ERRORS.unavailable, 503)
  }

  if (!(await sendSiteReportLead(lead))) return fail(ERRORS.unavailable, 503)
  return NextResponse.json({ ok: true })
}
