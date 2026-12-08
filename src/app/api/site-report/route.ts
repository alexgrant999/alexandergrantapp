import { NextResponse } from 'next/server'
import { checkAndRecord, clientIp, saveReport } from '@/lib/services/public-limit'
import { SafeFetchError } from '@/lib/services/safe-fetch'
import { createSiteReport, fetchErrorMessage, signReport } from '@/lib/services/site-report'
import { parseSiteReportRequest, SITE_URL_INVALID } from '@/lib/validators/site-report'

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

export async function POST(request: Request) {
  const deadline = AbortSignal.timeout(MODEL_DEADLINE_MS)
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(SITE_URL_INVALID, 400)
  }
  const parsed = parseSiteReportRequest(body)
  if (!parsed.ok) return fail(parsed.error, 400)
  if (!process.env.ANTHROPIC_API_KEY) return fail(ERRORS.paused, 503)

  let requestId: string
  try {
    const limit = await checkAndRecord('site_report', clientIp(request.headers), parsed.data.url)
    if (!limit.ok) return limit.reason === 'paused' ? fail(ERRORS.paused, 503) : fail(ERRORS.rate_limited, 429)
    requestId = limit.id
  } catch (err) {
    console.error('[site-report] limit check failed', err)
    return fail(ERRORS.unavailable, 503)
  }

  try {
    const report = await createSiteReport(parsed.data.url, deadline)
    await saveReport(requestId, report)
    return NextResponse.json({ ...report, token: signReport(report) })
  } catch (err) {
    if (err instanceof SafeFetchError) return fail(fetchErrorMessage(err), 422)
    console.error('[site-report] report failed', err)
    return fail(ERRORS.unavailable, 503)
  }
}
