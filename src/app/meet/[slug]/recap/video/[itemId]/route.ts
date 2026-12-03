import { viewerForPoll } from '@/lib/services/meetup-auth'
import { recapVideoUrl } from '@/lib/services/meetup-recap'
import { meetupIdSchema, groupSlugSchema } from '@/lib/validators/meetup-hub'

export const dynamic = 'force-dynamic'

const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })

/**
 * A demo's recording, for members only. After the same access check as the recap page it sends
 * the player to a link that expires, so the file streams straight from storage. Every refusal is
 * a 404, like the image route.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; itemId: string }> }) {
  const { slug, itemId } = await params
  if (!groupSlugSchema.safeParse(slug).success || !meetupIdSchema.safeParse(itemId).success) return NOT_FOUND()
  try {
    const url = await recapVideoUrl(slug, itemId, await viewerForPoll(slug))
    if (!url) return NOT_FOUND()
    return new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  } catch (err) {
    console.error('[meetup-recap] video route failed', err instanceof Error ? err.message : 'unknown error')
    return NOT_FOUND()
  }
}
