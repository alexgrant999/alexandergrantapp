import { z } from 'zod'
import { screenshotSchema } from '@/lib/validators/site-report'

/**
 * Google PageSpeed Insights loads a page on a simulated phone and sends back a picture of the top
 * of it and how long it took. Google does the loading on its own servers, so nothing here opens a
 * stranger's address in a browser.
 */

const ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed'
/** PageSpeed usually answers in 10 to 25 seconds. */
const PHONE_TEST_TIMEOUT_MS = 40_000

/** Lab numbers from a simulated mid-range phone on a slow connection, in Google's own words ("4.2 s"). */
export type PhoneSpeed = {
  score: number | null
  firstContent: string | null
  mainContent: string | null
  blockedTime: string | null
  layoutShift: string | null
  pageWeight: string | null
}
export type PhoneTest = { screenshot: string | null; speed: PhoneSpeed | null }

const audit = z.object({ displayValue: z.string().max(40).optional() }).optional()
const speedSchema = z.object({
  lighthouseResult: z.object({
    categories: z.object({ performance: z.object({ score: z.number().min(0).max(1).nullable() }) }),
    audits: z.object({
      'first-contentful-paint': audit,
      'largest-contentful-paint': audit,
      'total-blocking-time': audit,
      'cumulative-layout-shift': audit,
      'total-byte-weight': audit,
    }),
  }),
})
const screenshotResponseSchema = z.object({
  lighthouseResult: z.object({ audits: z.object({ 'final-screenshot': z.object({ details: z.object({ data: screenshotSchema }) }) }) }),
})

// Google puts a non-breaking space between a number and its unit.
const plain = (value: string | undefined) => value?.replace(/ /g, ' ').trim() || null

/** What the report uses from a PageSpeed answer. Each half is null when it is missing or not the kind accepted. */
export function parsePhoneTest(body: unknown): PhoneTest {
  const shot = screenshotResponseSchema.safeParse(body)
  const speed = speedSchema.safeParse(body)
  const result = speed.success ? speed.data.lighthouseResult : null
  return {
    screenshot: shot.success ? shot.data.lighthouseResult.audits['final-screenshot'].details.data : null,
    speed: result && {
      score: result.categories.performance.score === null ? null : Math.round(result.categories.performance.score * 100),
      firstContent: plain(result.audits['first-contentful-paint']?.displayValue),
      mainContent: plain(result.audits['largest-contentful-paint']?.displayValue),
      blockedTime: plain(result.audits['total-blocking-time']?.displayValue),
      layoutShift: plain(result.audits['cumulative-layout-shift']?.displayValue),
      pageWeight: plain(result.audits['total-byte-weight']?.displayValue),
    },
  }
}

/** Null without a key, or when Google is slow or refuses. Never throws. */
export async function runPhoneTest(url: string, signal?: AbortSignal): Promise<PhoneTest | null> {
  const key = process.env.PAGESPEED_API_KEY
  if (!key) return null
  const query = new URLSearchParams({ url, strategy: 'mobile', category: 'performance', key })
  const timeout = AbortSignal.timeout(PHONE_TEST_TIMEOUT_MS)
  try {
    const res = await fetch(`${ENDPOINT}?${query}`, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, cache: 'no-store' })
    if (!res.ok) {
      console.warn('[site-report] phone test refused', res.status)
      return null
    }
    return parsePhoneTest(await res.json())
  } catch (err) {
    // The name only: the request address holds the key.
    console.warn('[site-report] phone test failed', err instanceof Error ? err.name : 'unknown')
    return null
  }
}
