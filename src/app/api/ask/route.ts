import { NextResponse } from 'next/server'
import { startAsk } from '@/lib/services/ask'
import { checkAndRecord, clientIp } from '@/lib/services/public-limit'
import { ASK_INVALID, parseAskRequest } from '@/lib/validators/ask'

// A literal, as Next reads it statically. startAsk's ASK_DEADLINE_MS (25s) ends the reply inside it.
export const maxDuration = 30

// No booking offer in these: the UI adds its own link beside the error.
const ERRORS = {
  rate_limited: 'You have asked a lot for now. Please try again later.',
  paused: 'The assistant is resting for today.',
  unavailable: 'The assistant could not answer just now. Please try again in a minute.',
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

/** A visitor's question, answered as a plain text stream. Errors before the first words are JSON. */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fail(ASK_INVALID, 400)
  }
  const parsed = parseAskRequest(body)
  if (!parsed.ok) return fail(parsed.error, 400)
  if (!process.env.ANTHROPIC_API_KEY) return fail(ERRORS.paused, 503)

  try {
    const limit = await checkAndRecord('ask', clientIp(request.headers), parsed.data.messages.at(-1)?.content ?? '')
    if (!limit.ok) return limit.reason === 'paused' ? fail(ERRORS.paused, 503) : fail(ERRORS.rate_limited, 429)
  } catch (err) {
    console.error('[ask] limit check failed', err)
    return fail(ERRORS.unavailable, 503)
  }

  let reply: Awaited<ReturnType<typeof startAsk>>
  try {
    reply = await startAsk(parsed.data.messages, parsed.data.topic)
  } catch (err) {
    console.error('[ask] reply failed to start', err)
    return fail(ERRORS.unavailable, 503)
  }

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await reply.chunks.next()
        if (next.done) controller.close()
        else controller.enqueue(encoder.encode(next.value))
      } catch (err) {
        // Mid-stream the status is already sent, so the contract is to just end the text.
        if (!request.signal.aborted) console.error('[ask] reply ended early', err)
        try {
          controller.close()
        } catch {
          // Already cancelled by the visitor leaving.
        }
      }
    },
    cancel() {
      reply.abort()
    },
  })

  return new Response(stream, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}
