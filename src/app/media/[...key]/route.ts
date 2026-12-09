import { mediaKey, readPageImage } from '@/lib/services/page-images'

export const dynamic = 'force-dynamic'

const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })

/**
 * A picture uploaded in the page editor, public. Only a key with a PageImage row is served, with
 * the type read from the file when it was uploaded. Keys are random and never reused, so the
 * response can be cached for good.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = mediaKey((await params).key)
  if (!key) return NOT_FOUND()
  try {
    const image = await readPageImage(key)
    if (!image) return NOT_FOUND()
    return new Response(image.body, {
      headers: {
        'Content-Type': image.contentType,
        'Content-Length': String(image.size),
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    })
  } catch (err) {
    console.error('[page-images] media route failed', err instanceof Error ? err.message : 'unknown error')
    return NOT_FOUND()
  }
}
