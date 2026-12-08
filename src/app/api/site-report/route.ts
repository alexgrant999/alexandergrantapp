import { after, NextResponse } from 'next/server'
import { checkAndRecord, clientIp } from '@/lib/services/public-limit'
import { SafeFetchError } from '@/lib/services/safe-fetch'
import { createSiteReport, fetchErrorMessage, signReport } from '@/lib/services/site-report'
import { attachClientRef, failRun, finishRun, sendWaitingLeads } from '@/lib/services/site-report-leads'
import { parseSiteReportRun, SITE_URL_INVALID } from '@/lib/validators/site-report'

export const maxDuration = 240

/** Leaves room under maxDuration for the response after the model call. */
const MODEL_DEADLINE_MS = 200_000

// No booking offer in these: the UI adds its own link beside the error.
const ERRORS = {
  rate_limited: 'You have run a few reports already. Please try again later.',
  paused: 'Site reports are paused for today. Please try again tomorrow.',
  unavailable: 'The report could not be written just now. Please try again in a minute.',
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

/**
 * Writes the report. The run is kept with its outcome, and anyone who left an email while it was
 * written is sent it after the response, so it still arrives if they closed the tab.
 */
export async function POST(request: Request) {
  const deadline = AbortSignal.timeout(MODEL_DEADLINE_MS)
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(SITE_URL_INVALID, 400)
  }
  const parsed = parseSiteReportRun(body)
  if (!parsed.ok) return fail(parsed.error, 400)
  if (!process.env.ANTHROPIC_API_KEY) return fail(ERRORS.paused, 503)

  let runId: string
  try {
    const limit = await checkAndRecord('site_report', clientIp(request.headers), parsed.data.url)
    if (!limit.ok) return limit.reason === 'paused' ? fail(ERRORS.paused, 503) : fail(ERRORS.rate_limited, 429)
    runId = limit.id
  } catch (err) {
    console.error('[site-report] limit check failed', err)
    return fail(ERRORS.unavailable, 503)
  }
  if (parsed.data.clientRef) await attachClientRef(runId, parsed.data.clientRef)

  try {
    const report = await createSiteReport(parsed.data.url, deadline)
    await finishRun(runId, report)
    after(() => sendWaitingLeads(runId, report))
    return NextResponse.json({ ...report, token: signReport(report), ref: runId })
  } catch (err) {
    after(() => failRun(runId))
    if (err instanceof SafeFetchError) return fail(fetchErrorMessage(err), 422)
    console.error('[site-report] report failed', err)
    return fail(ERRORS.unavailable, 503)
  }
}
