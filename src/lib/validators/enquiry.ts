import { z } from 'zod'
import { cleanText } from '@/lib/validators/ask'

export type Enquiry = { email: string; question: string; name?: string; source: string }

export const ENQUIRY_MAX_CHARS = 1000
export const ENQUIRY_INVALID = 'Please check your email address and try again.'
export const ENQUIRY_EMPTY = 'Please type your question.'
export const ENQUIRY_TOO_LONG = `Please keep your question under ${ENQUIRY_MAX_CHARS} characters.`
/** Where a request came from when the page did not say, or said something that is not a slug. */
export const ENQUIRY_SOURCE_UNKNOWN = 'unknown'

/** `company` is a honeypot, checked by the route before this schema. A source that is not a short slug is dropped, never a reason to refuse a question. */
export const enquirySchema = z.object({
  email: z
    .string()
    .max(254, ENQUIRY_INVALID)
    .transform(value => value.trim().toLowerCase())
    .pipe(z.email(ENQUIRY_INVALID)),
  question: z
    .string(ENQUIRY_EMPTY)
    .transform(value => cleanText(value).trim())
    .pipe(z.string().min(1, ENQUIRY_EMPTY).max(ENQUIRY_MAX_CHARS, ENQUIRY_TOO_LONG)),
  name: z
    .string()
    .max(200, 'Please shorten your name.')
    .optional()
    .transform(value => (value ? cleanText(value).replace(/\s+/g, ' ').trim() : ''))
    .pipe(z.string().max(80, 'Please shorten your name.'))
    .transform(value => value || undefined),
  source: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(40)
    .catch(ENQUIRY_SOURCE_UNKNOWN),
}) satisfies z.ZodType<Enquiry>

/** Any issue without its own message (a wrong type, a missing field) reads as ENQUIRY_INVALID. */
export function parseEnquiry(body: unknown): { ok: true; data: Enquiry } | { ok: false; error: string } {
  const parsed = enquirySchema.safeParse(body, { error: () => ENQUIRY_INVALID })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? ENQUIRY_INVALID }
}
