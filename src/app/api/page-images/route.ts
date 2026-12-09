import { hasSession } from '@/lib/auth/session'
import { listPageImages, PAGE_IMAGE_MAX_BYTES, pageImageStorageReady, readBodyCapped, STORAGE_OFF, uploadPageImage } from '@/lib/services/page-images'
import type { PageImageListResponse, PageImageUploadResponse } from '@/types/page-editor'

export const dynamic = 'force-dynamic'

// Room for the multipart boundary and headers around a file at the limit.
const BODY_MAX_BYTES = PAGE_IMAGE_MAX_BYTES + 64 * 1024

function error(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

// The session cookie is SameSite=Lax, which still rides along from sibling subdomains such as the
// meetup site. Server actions check the origin for this reason; this route does the same.
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host'))?.split(',')[0].trim()
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/** The page editor's picture upload. Multipart, field `file`. The middleware also guards /api, this check is the one that counts. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return error('Uploads are only accepted from the editor on this site.', 403)
  if (!(await hasSession())) return error('You are signed out. Sign in again, then upload.', 401)
  if (!pageImageStorageReady()) return error(STORAGE_OFF, 503)
  const tooBig = () => error('Pictures can be up to 4 MB. Save it smaller and try again.', 413)
  if (Number(request.headers.get('content-length') ?? 0) > BODY_MAX_BYTES) return tooBig()

  // Read with a cap rather than request.formData(), which buffers a body of any length.
  const raw = await readBodyCapped(request.body, BODY_MAX_BYTES)
  if (!raw) return tooBig()
  let file: FormDataEntryValue | null
  try {
    file = (await new Response(raw, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData()).get('file')
  } catch {
    return error('Send the picture as a form upload in the field "file".', 400)
  }
  if (!file || typeof file === 'string') return error('Choose a picture to upload.', 400)
  if (file.size > PAGE_IMAGE_MAX_BYTES) return tooBig()

  const result = await uploadPageImage(new Uint8Array(await file.arrayBuffer()))
  if (!result.ok) return error(result.error, result.status)
  const body: PageImageUploadResponse = { image: result.image }
  return Response.json(body, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}

/** Uploads newest first, then the pictures already in /public. */
export async function GET() {
  if (!(await hasSession())) return error('You are signed out. Sign in again.', 401)
  const body: PageImageListResponse = { images: await listPageImages() }
  return Response.json(body, { headers: { 'Cache-Control': 'no-store' } })
}
