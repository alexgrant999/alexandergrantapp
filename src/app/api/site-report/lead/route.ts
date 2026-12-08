import { NextResponse } from 'next/server'
import { checkAndRecord, clientIp, saveReport } from '@/lib/services/public-limit'
import { isLeadConfigured, sendSiteReportLead, verifyReturnedReport } from '@/lib/services/site-report'
import { isHoneypotFilled, LEAD_INVALID, parseSiteReportLead } from '@/lib/validators/site-report'

const ERRORS = {
  rate_limited: 'You have asked for a few reports by email already. Please try again later.',
  expired: 'That report is too old to send. Read the page again, then ask for it by email.',
  paused: 'Requests are paused for today. Please email alexandergrantapp@gmail.com instead.',
  unavailable: 'Your request could not be sent just now. Please email alexandergrantapp@gmail.com instead.',
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

/** A visitor asking for their report by email. Sends it to the address they gave, and tells Alex. */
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

  const report = verifyReturnedReport(body)
  if (!report) return fail(ERRORS.expired, 410)

  const lead = parsed.data
  try {
    const limit = await checkAndRecord('site_report_lead', clientIp(request.headers), `${report.url} from ${lead.name ? `${lead.name} ` : ''}<${lead.email}>`)
    if (!limit.ok) return limit.reason === 'paused' ? fail(ERRORS.paused, 503) : fail(ERRORS.rate_limited, 429)
    await saveReport(limit.id, report)
  } catch (err) {
    console.error('[site-report-lead] limit check failed', err)
    return fail(ERRORS.unavailable, 503)
  }

  if (!(await sendSiteReportLead(lead, report))) return fail(ERRORS.unavailable, 503)
  return NextResponse.json({ ok: true })
}
