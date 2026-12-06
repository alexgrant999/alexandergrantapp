import { z } from 'zod'

export type AskMessage = { role: 'user' | 'assistant'; content: string }
export type AskRequest = { messages: AskMessage[] }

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
