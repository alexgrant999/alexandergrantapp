import { z } from 'zod'
import { screenshotSchema } from '@/lib/validators/site-report'

/**
 * A phone-sized picture of the top of a page, taken by Google PageSpeed Insights. Google loads
 * the page on its own servers, so nothing here opens a stranger's address in a browser.
 */

const ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed'
/** PageSpeed usually answers in 10 to 25 seconds. Past this the report goes out without a picture. */
const SCREENSHOT_TIMEOUT_MS = 40_000

const responseSchema = z.object({
  lighthouseResult: z.object({ audits: z.object({ 'final-screenshot': z.object({ details: z.object({ data: screenshotSchema }) }) }) }),
})

/** The picture from a PageSpeed answer, or null when there is none of the kind the report accepts. */
export function pickScreenshot(body: unknown): string | null {
  const parsed = responseSchema.safeParse(body)
  return parsed.success ? parsed.data.lighthouseResult.audits['final-screenshot'].details.data : null
}

/** Null without a key, or when Google is slow, refuses or sends no picture. Never throws. */
export async function capturePageScreenshot(url: string, signal?: AbortSignal): Promise<string | null> {
  const key = process.env.PAGESPEED_API_KEY
  if (!key) return null
  const query = new URLSearchParams({ url, strategy: 'mobile', category: 'performance', key })
  const timeout = AbortSignal.timeout(SCREENSHOT_TIMEOUT_MS)
  try {
    const res = await fetch(`${ENDPOINT}?${query}`, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, cache: 'no-store' })
    if (!res.ok) {
      console.warn('[site-report] screenshot refused', res.status)
      return null
    }
    return pickScreenshot(await res.json())
  } catch (err) {
    // The name only: the request address holds the key.
    console.warn('[site-report] screenshot failed', err instanceof Error ? err.name : 'unknown')
    return null
  }
}
