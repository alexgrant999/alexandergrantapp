'use server'

import { z } from 'zod'
import type { LandingContent } from '@/components/landing/types'
import { hasSession } from '@/lib/auth/session'
import { discardDraft, getVersionContent, publishPage, restoreVersion, revertToCode, saveDraft } from '@/lib/services/page-content'
import type { PageActionError, PageActionResult, PageEditorState } from '@/types/page-editor'

// Server actions are public endpoints. The middleware lets action POSTs to /edit/* through without
// a session, so the editor gets 'unauthorized' rather than a redirect. The session check in each
// one is the real gate, and the content is validated again in the service.

const UNAUTHORIZED: PageActionError = { ok: false, code: 'unauthorized', error: 'You are signed out. Sign in again, then retry.' }
const BAD_REQUEST: PageActionError = { ok: false, code: 'invalid', error: 'That request was not understood. Reload the page and try again.' }

const pathSchema = z.string().min(1).max(200)
const revisionSchema = z.number().int().min(0).max(2_147_483_647)
const versionIdSchema = z.string().min(1).max(100)
const noteSchema = z.string().max(1000).optional()

export async function saveDraftAction(path: string, content: unknown, revision: number): Promise<PageActionResult<{ revision: number; draftSavedAt: string }>> {
  if (!(await hasSession())) return UNAUTHORIZED
  if (!pathSchema.safeParse(path).success || !revisionSchema.safeParse(revision).success) return BAD_REQUEST
  return saveDraft(path, content, revision)
}

export async function publishPageAction(path: string, content: unknown, revision: number, note?: string): Promise<PageActionResult<PageEditorState>> {
  if (!(await hasSession())) return UNAUTHORIZED
  if (!pathSchema.safeParse(path).success || !revisionSchema.safeParse(revision).success || !noteSchema.safeParse(note).success) return BAD_REQUEST
  return publishPage(path, content, revision, note)
}

export async function discardDraftAction(path: string, revision: number): Promise<PageActionResult<PageEditorState>> {
  if (!(await hasSession())) return UNAUTHORIZED
  if (!pathSchema.safeParse(path).success || !revisionSchema.safeParse(revision).success) return BAD_REQUEST
  return discardDraft(path, revision)
}

export async function revertToCodeAction(path: string, revision: number): Promise<PageActionResult<PageEditorState>> {
  if (!(await hasSession())) return UNAUTHORIZED
  if (!pathSchema.safeParse(path).success || !revisionSchema.safeParse(revision).success) return BAD_REQUEST
  return revertToCode(path, revision)
}

export async function restoreVersionAction(path: string, versionId: string, revision: number): Promise<PageActionResult<PageEditorState>> {
  if (!(await hasSession())) return UNAUTHORIZED
  if (!pathSchema.safeParse(path).success || !versionIdSchema.safeParse(versionId).success || !revisionSchema.safeParse(revision).success) return BAD_REQUEST
  return restoreVersion(path, versionId, revision)
}

export async function getVersionContentAction(path: string, versionId: string): Promise<PageActionResult<LandingContent>> {
  if (!(await hasSession())) return UNAUTHORIZED
  if (!pathSchema.safeParse(path).success || !versionIdSchema.safeParse(versionId).success) return BAD_REQUEST
  return getVersionContent(path, versionId)
}
