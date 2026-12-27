import { z } from 'zod'

export type AskMessage = { role: 'user' | 'assistant'; content: string }
/** Which page's box is asking. Absent for the homepage. */
export type AskTopic = 'first-job'
export type AskRequest = { messages: AskMessage[]; topic?: AskTopic }

export const ASK_MAX_CHARS = 600
export const ASK_MAX_USER_TURNS = 6
/** Replies run to about 120 words, which can pass ASK_MAX_CHARS. They come back from the client, so they are still capped. */
export const ASK_MAX_ASSISTANT_CHARS = 2000

export const ASK_INVALID = 'Please check your message and try again.'
export const ASK_TOO_LONG = `Please keep each message under ${ASK_MAX_CHARS} characters.`
export const ASK_TOO_MANY_TURNS = 'That is as far as this chat goes. Alex can pick it up from here.'

/** Postgres text cannot hold a NUL, and a lone surrogate is not valid UTF-8 on the way to the database or the API. */
export function cleanText(value: string): string {
  return value.replace(/\u0000/g, '').toWellFormed()
}

const userMessage = z.object({
  role: z.literal('user'),
  content: z
    .string()
    .transform(value => cleanText(value).trim())
    .pipe(z.string().min(1, 'Please type a message.').max(ASK_MAX_CHARS, ASK_TOO_LONG)),
})

const assistantMessage = z.object({
  role: z.literal('assistant'),
  content: z
    .string()
    .transform(value => cleanText(value).trim())
    .pipe(z.string().max(ASK_MAX_ASSISTANT_CHARS)),
})

export const askRequestSchema = z
  .object({
    messages: z
      .array(z.discriminatedUnion('role', [userMessage, assistantMessage]))
      .min(1)
      .max(ASK_MAX_USER_TURNS * 2, ASK_TOO_MANY_TURNS),
    topic: z.literal('first-job').optional(),
  })
  .superRefine((value, ctx) => {
    if (value.messages.at(-1)?.role !== 'user') ctx.addIssue({ code: 'custom', message: ASK_INVALID, path: ['messages'] })
    if (value.messages.filter(m => m.role === 'user').length > ASK_MAX_USER_TURNS) {
      ctx.addIssue({ code: 'custom', message: ASK_TOO_MANY_TURNS, path: ['messages'] })
    }
  }) satisfies z.ZodType<AskRequest>

/** Any issue without its own message (a wrong type, a missing field) reads as ASK_INVALID. */
export function parseAskRequest(body: unknown): { ok: true; data: AskRequest } | { ok: false; error: string } {
  const parsed = askRequestSchema.safeParse(body, { error: () => ASK_INVALID })
  if (parsed.success) return { ok: true, data: parsed.data }
  return { ok: false, error: parsed.error.issues[0]?.message ?? ASK_INVALID }
}

/** Shortens at a word where it can, ending in "..." so the reader can tell. Never longer than `max`. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 3)
  const space = cut.search(/\s\S*$/)
  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}...`
}

/** A short question back, rather than a plan that happens to end on one. */
export function isFirstJobQuestion(reply: string): boolean {
  const text = reply.trim()
  return text.endsWith('?') && text.length <= 240
}

const FIRST_JOB_REPLY_LABEL = 'What the AI wrote back:'
/** Less of the reply than this is not worth sending. */
const FIRST_JOB_MIN_REPLY = 80

/** What the first job box sends to Alex: the visitor's own words first, then as much of the reply as fits in `max`. */
export function firstJobEnquiry(asked: string[], reply: string, max: number): string {
  const own = shorten(asked.map(text => text.trim()).filter(Boolean).join('\n\n'), max)
  const start = `${own}\n\n${FIRST_JOB_REPLY_LABEL}\n`
  const text = reply.trim()
  const room = max - start.length
  if (!text || (room < text.length && room < FIRST_JOB_MIN_REPLY)) return own
  return start + shorten(text, room)
}
