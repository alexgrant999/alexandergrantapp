/** The server's own sentence when it sent one, otherwise the fallback. */
export function errorFrom(body: unknown, fallback: string) {
  return body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' && body.error.trim() ? body.error : fallback
}
