import { viewerForPoll } from '@/lib/services/meetup-auth'
import { readRecapImage } from '@/lib/services/meetup-recap'
import { meetupIdSchema, groupSlugSchema } from '@/lib/validators/meetup-hub'

export const dynamic = 'force-dynamic'

const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })

/**
 * A recap screenshot, after the same access check as the recap page. Every refusal is a 404,
 * never a redirect to sign in, so the route says nothing about what exists. The page loads it
 * with a plain img, which sends the member cookie; the next/image optimizer would not.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; itemId: string }> }) {
  const { slug, itemId } = await params
  if (!groupSlugSchema.safeParse(slug).success || !meetupIdSchema.safeParse(itemId).success) return NOT_FOUND()
  try {
    const image = await readRecapImage(slug, itemId, await viewerForPoll(slug))
    if (!image) return NOT_FOUND()
    return new Response(image.body, {
      headers: {
        'Content-Type': image.contentType,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (err) {
    console.error('[meetup-recap] image route failed', err instanceof Error ? err.message : 'unknown error')
    return NOT_FOUND()
  }
}
