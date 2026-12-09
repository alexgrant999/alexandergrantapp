import type { LandingContent } from '@/components/landing/types'

/** One published snapshot of a page, newest first in lists. */
export type PageVersionSummary = { id: string; createdAt: string; note: string | null }

/**
 * Everything the editor needs for one page.
 * `code` is the version in the repo. `published` is what visitors see when it is not null, otherwise
 * they see `code`. `draft` is saved work that visitors do not see.
 * `revision` goes up by one on every write to the page's row. A write that sends a stale revision is refused.
 */
export type PageEditorState = {
  path: string
  code: LandingContent
  published: LandingContent | null
  draft: LandingContent | null
  draftSavedAt: string | null
  publishedAt: string | null
  revision: number
  versions: PageVersionSummary[]
}

export type PageFieldIssue = { path: string; message: string }

export type PageActionError = {
  ok: false
  /** conflict: the revision sent was stale, reload. invalid: `issues` lists the fields. */
  code: 'unauthorized' | 'not_found' | 'invalid' | 'conflict' | 'failed'
  error: string
  issues?: PageFieldIssue[]
}

export type PageActionResult<T> = { ok: true; data: T } | PageActionError

/** One row on the dashboard list of editable pages. */
export type PageListRow = { path: string; crumb: string; title: string; status: 'code' | 'published' | 'draft'; publishedAt: string | null; draftSavedAt: string | null }

/** A picture the editor can place: an upload or a file already in /public. */
export type PageImageInfo = { src: string; width: number | null; height: number | null; uploadedAt: string | null }

/** POST /api/page-images (multipart, field `file`) answers with this, or `{ error: string }` and a 4xx status. */
export type PageImageUploadResponse = { image: PageImageInfo }
/** GET /api/page-images answers with this. */
export type PageImageListResponse = { images: PageImageInfo[] }
