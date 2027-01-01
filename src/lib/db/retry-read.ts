import { Prisma } from '@prisma/client'

// Cannot reach the server, server timed out, server closed the connection, no free connection in the pool.
const UNREACHABLE = new Set(['P1001', 'P1002', 'P1017', 'P2024'])
const WAITS_MS = [300, 1_000]
/** No new try starts after this long, because a failed connection can itself take 5 to 10 seconds and a visitor is waiting. */
const LAST_TRY_MS = 12_000

/** True when the database did not answer, as opposed to answering with an error. */
export function isUnreachable(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) return UNREACHABLE.has(err.code)
  // Prisma often leaves errorCode empty when the first connection fails.
  if (err instanceof Prisma.PrismaClientInitializationError) return err.errorCode === undefined || UNREACHABLE.has(err.errorCode)
  return false
}

/**
 * Runs a read, and runs it again when the database did not answer. Neon sleeps when idle, and the
 * first connection after that can fail. Reads only: a write may have landed before the connection dropped.
 */
export async function retryRead<T>(label: string, read: () => Promise<T>, waits: number[] = WAITS_MS): Promise<T> {
  const started = Date.now()
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await read()
      if (attempt > 0) console.warn(`[db] ${label} worked on try ${attempt + 1}, after ${Date.now() - started} ms`)
      return result
    } catch (err) {
      const wait = waits[attempt]
      if (wait === undefined || !isUnreachable(err) || Date.now() - started + wait > LAST_TRY_MS) throw err
      await new Promise(resolve => setTimeout(resolve, wait))
    }
  }
}
