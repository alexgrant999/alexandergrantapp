import { cache } from 'react'
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { findLandingPage, LANDING_PAGES } from '@/components/landing/registry'
import type { LandingContent } from '@/components/landing/types'
import { validateLandingContent, type PageContentMode } from '@/lib/validators/page-content'
import type { PageActionError, PageActionResult, PageEditorState, PageListRow } from '@/types/page-editor'

/**
 * Edited landing page content: what visitors see, the editor's drafts, publishing and history.
 *
 * Server only. The caller checks the session (src/app/edit/actions.ts). Every write here checks
 * the path is in the registry, validates the content again, and does a compare and set on
 * `revision`, so a second tab holding an older revision is refused rather than overwriting.
 *
 * Until prisma/page-content.sql has run, pages show the version in code, the editor opens with
 * nothing saved, and every write answers SETUP_MISSING.
 */

export const VERSIONS_KEPT = 50
export const NOTE_MAX = 200
const LIVE_READ_TIMEOUT_MS = 2500

export const SETUP_MISSING = 'The page editor tables are not set up yet. Run prisma/page-content.sql on the database, then try again.'

const CONFLICT: PageActionError = { ok: false, code: 'conflict', error: 'This page changed in another tab or window. Reload to get the latest version, then make your change again.' }
const NOT_FOUND: PageActionError = { ok: false, code: 'not_found', error: 'The editor cannot change that page.' }
const FAILED: PageActionError = { ok: false, code: 'failed', error: 'That did not save. Please try again.' }

const REVERT_NOTE = 'Published version, saved when the page went back to the version in code'

export function pageContentTag(path: string): string {
  return `page-content:${path}`
}

const warned = new Set<string>()
function warnOnce(key: string, message: string, err?: unknown): void {
  if (warned.has(key)) return
  warned.add(key)
  console.error(`[page-content] ${message}`, err instanceof Error ? err.message : '')
}

function isMissingTable(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2021'
}

class Conflict extends Error {}

// Pure parts, tested without a database.

export type PageRow = {
  path: string
  draft: Prisma.JsonValue | null
  published: Prisma.JsonValue | null
  draftSavedAt: Date | null
  publishedAt: Date | null
  revision: number
}

export type VersionRow = { id: string; createdAt: Date; note: string | null }

/** Stored content checked again, because the rules can tighten after it was saved. Null when it no longer passes. */
export function storedContent(value: Prisma.JsonValue | null, mode: PageContentMode, path: string): LandingContent | null {
  if (value === null) return null
  const checked = validateLandingContent(value, mode, path)
  if (checked.ok) return checked.content
  console.warn(`[page-content] the stored ${mode === 'publish' ? 'published version' : 'draft'} of ${path} no longer passes validation`, checked.issues.slice(0, 3))
  return null
}

export function buildEditorState(code: LandingContent, row: PageRow | null, versions: VersionRow[]): PageEditorState {
  const published = row ? storedContent(row.published, 'publish', code.path) : null
  const draft = row ? storedContent(row.draft, 'draft', code.path) : null
  return {
    path: code.path,
    code,
    published,
    draft,
    draftSavedAt: draft && row?.draftSavedAt ? row.draftSavedAt.toISOString() : null,
    publishedAt: published && row?.publishedAt ? row.publishedAt.toISOString() : null,
    revision: row?.revision ?? 0,
    versions: versions.map(v => ({ id: v.id, createdAt: v.createdAt.toISOString(), note: v.note })),
  }
}

export function pageListRow(code: LandingContent, row: PageRow | null): PageListRow {
  const state = buildEditorState(code, row, [])
  return {
    path: code.path,
    crumb: code.crumb,
    title: (state.published ?? code).title,
    status: state.draft ? 'draft' : state.published ? 'published' : 'code',
    publishedAt: state.publishedAt,
    draftSavedAt: state.draftSavedAt,
  }
}

/** A note as stored: trimmed, capped at NOTE_MAX code points, and null when empty. */
export function cleanNote(note: string | undefined): string | null {
  if (!note) return null
  // By code point, so the cut cannot leave half of an emoji, which Postgres refuses.
  const trimmed = Array.from(note.trim()).slice(0, NOTE_MAX).join('').trim()
  return trimmed ? trimmed : null
}

export function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function invalid(issues: { path: string; message: string }[]): PageActionError {
  return { ok: false, code: 'invalid', error: issues.length === 1 ? issues[0].message : `${issues.length} fields need a look before this can be saved.`, issues }
}

// Reading

const ROW_SELECT = { path: true, draft: true, published: true, draftSavedAt: true, publishedAt: true, revision: true } as const satisfies Prisma.PageContentSelect

type Db = Prisma.TransactionClient

async function loadState(db: Db, code: LandingContent): Promise<PageEditorState> {
  const [row, versions] = await Promise.all([
    db.pageContent.findUnique({ where: { path: code.path }, select: ROW_SELECT }),
    db.pageContentVersion.findMany({
      where: { path: code.path },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: VERSIONS_KEPT,
      select: { id: true, createdAt: true, note: true },
    }),
  ])
  return buildEditorState(code, row, versions)
}

/**
 * What visitors see at `code.path`: the published version when there is one and it still passes
 * the strict rules, otherwise `code`. Cached under pageContentTag(path), which every publish and
 * revert expires. Never throws: a missing table, a database error or a bad row all give `code`.
 * Shared within a request, so generateMetadata and the page make one lookup between them.
 */
export const getLiveContent = cache(async (code: LandingContent): Promise<LandingContent> => {
  if (!findLandingPage(code.path)) return code
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const read = unstable_cache(readPublished, ['page-content-published', code.path], { tags: [pageContentTag(code.path)], revalidate: 3600 })(code.path)
    // A database that hangs on a cache miss would otherwise hold up an ad landing page.
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer in ${LIVE_READ_TIMEOUT_MS} ms`)), LIVE_READ_TIMEOUT_MS)
    })
    return (await Promise.race([read, timeout])) ?? code
  } catch (err) {
    warnOnce(`read:${code.path}`, `reading the published version of ${code.path} failed, showing the version in code`, err)
    return code
  } finally {
    clearTimeout(timer)
  }
})

// A missing table is cached as "nothing published": nothing can be published until it exists,
// and the first publish expires the tag. Any other error throws so it is not cached.
async function readPublished(path: string): Promise<LandingContent | null> {
  let row: { published: Prisma.JsonValue | null } | null
  try {
    row = await prisma.pageContent.findUnique({ where: { path }, select: { published: true } })
  } catch (err) {
    if (!isMissingTable(err)) throw err
    warnOnce('missing-table', 'the PageContent table does not exist yet, so every page shows the version in code. Run prisma/page-content.sql.')
    return null
  }
  if (!row?.published) return null
  const checked = validateLandingContent(row.published, 'publish', path)
  if (checked.ok) return checked.content
  warnOnce(`invalid:${path}`, `the published version of ${path} no longer passes validation, showing the version in code`)
  return null
}

/** Null when the path is not in the registry. Before the tables exist, the state has nothing saved. */
export async function getPageEditorState(path: string): Promise<PageEditorState | null> {
  const code = findLandingPage(path)
  if (!code) return null
  try {
    return await loadState(prisma, code)
  } catch (err) {
    if (!isMissingTable(err)) throw err
    warnOnce('missing-table-editor', 'the page editor tables do not exist yet. Run prisma/page-content.sql.')
    return buildEditorState(code, null, [])
  }
}

/** Every page in the registry, in registry order, with what visitors see now. */
export async function listEditablePages(): Promise<PageListRow[]> {
  let rows: PageRow[] = []
  try {
    rows = await prisma.pageContent.findMany({ where: { path: { in: LANDING_PAGES.map(p => p.path) } }, select: ROW_SELECT })
  } catch (err) {
    if (!isMissingTable(err)) throw err
    warnOnce('missing-table-list', 'the page editor tables do not exist yet. Run prisma/page-content.sql.')
  }
  return LANDING_PAGES.map(code => pageListRow(code, rows.find(r => r.path === code.path) ?? null))
}

// Writing

type RowWrite = Pick<Prisma.PageContentCreateManyInput, 'draft' | 'published' | 'draftSavedAt' | 'publishedAt'>

/**
 * The compare and set: the update only matches the revision the caller saw. Revision 0 means the
 * caller saw no row (or one put in by hand at the default), so when the update matches nothing
 * the row is inserted, and an insert that finds a row already there is a conflict. Either way two
 * writers holding the same revision cannot both succeed.
 */
async function writeRow(db: Db, path: string, revision: number, data: RowWrite): Promise<number> {
  const updated = await db.pageContent.updateMany({ where: { path, revision }, data: { ...data, revision: { increment: 1 } } })
  if (updated.count === 1) return revision + 1
  if (revision !== 0) throw new Conflict()
  const created = await db.pageContent.createMany({ data: [{ path, revision: 1, ...data }], skipDuplicates: true })
  if (created.count !== 1) throw new Conflict()
  return 1
}

async function trimVersions(db: Db, path: string): Promise<void> {
  const stale = await db.pageContentVersion.findMany({
    where: { path },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: VERSIONS_KEPT,
    select: { id: true },
  })
  if (stale.length > 0) await db.pageContentVersion.deleteMany({ where: { id: { in: stale.map(v => v.id) } } })
}

function expireLivePage(path: string): void {
  revalidateTag(pageContentTag(path), { expire: 0 })
  revalidatePath(path)
}

/** Runs one write for a registered page, mapping a stale revision, a missing table or a database error to a result. */
async function write<T>(path: string, revision: number, run: (code: LandingContent) => Promise<PageActionResult<T>>): Promise<PageActionResult<T>> {
  const code = findLandingPage(path)
  if (!code) return NOT_FOUND
  if (!isRevision(revision)) return { ok: false, code: 'invalid', error: 'The page revision is missing. Reload the page.' }
  try {
    return await run(code)
  } catch (err) {
    if (err instanceof Conflict) return CONFLICT
    if (isMissingTable(err)) return { ok: false, code: 'failed', error: SETUP_MISSING }
    console.error(`[page-content] a write to ${path} failed`, err instanceof Error ? err.message : 'unknown error')
    return FAILED
  }
}

export function saveDraft(path: string, content: unknown, revision: number): Promise<PageActionResult<{ revision: number; draftSavedAt: string }>> {
  return write(path, revision, async () => {
    const checked = validateLandingContent(content, 'draft', path)
    if (!checked.ok) return invalid(checked.issues)
    const draftSavedAt = new Date()
    const next = await writeRow(prisma, path, revision, { draft: checked.content, draftSavedAt })
    return { ok: true, data: { revision: next, draftSavedAt: draftSavedAt.toISOString() } }
  })
}

/** Strict validation, then `published` is replaced, the draft cleared, and a version kept, all in one transaction. */
export async function publishPage(path: string, content: unknown, revision: number, note?: string): Promise<PageActionResult<PageEditorState>> {
  const result = await write(path, revision, async code => {
    const checked = validateLandingContent(content, 'publish', path)
    if (!checked.ok) return invalid(checked.issues)
    const state = await prisma.$transaction(async tx => {
      await writeRow(tx, path, revision, { published: checked.content, publishedAt: new Date(), draft: Prisma.DbNull, draftSavedAt: null })
      await tx.pageContentVersion.create({ data: { path, content: checked.content, note: cleanNote(note) } })
      await trimVersions(tx, path)
      return loadState(tx, code)
    })
    return { ok: true, data: state }
  })
  if (result.ok) expireLivePage(path)
  return result
}

export function discardDraft(path: string, revision: number): Promise<PageActionResult<PageEditorState>> {
  return write(path, revision, async code => {
    const state = await prisma.$transaction(async tx => {
      const row = await tx.pageContent.findUnique({ where: { path }, select: { revision: true, draft: true } })
      if ((row?.revision ?? 0) !== revision) throw new Conflict()
      if (row && row.draft !== null) await writeRow(tx, path, revision, { draft: Prisma.DbNull, draftSavedAt: null })
      return loadState(tx, code)
    })
    return { ok: true, data: state }
  })
}

/** Visitors see the version in code again. The published content is kept as a version first. A draft is left alone. */
export async function revertToCode(path: string, revision: number): Promise<PageActionResult<PageEditorState>> {
  let changed = false
  const result = await write(path, revision, async code => {
    const state = await prisma.$transaction(async tx => {
      const row = await tx.pageContent.findUnique({ where: { path }, select: { revision: true, published: true } })
      if ((row?.revision ?? 0) !== revision) throw new Conflict()
      if (row && row.published !== null) {
        await writeRow(tx, path, revision, { published: Prisma.DbNull, publishedAt: null })
        await tx.pageContentVersion.create({ data: { path, content: row.published as Prisma.InputJsonValue, note: REVERT_NOTE } })
        await trimVersions(tx, path)
        changed = true
      }
      return loadState(tx, code)
    })
    return { ok: true, data: state }
  })
  if (result.ok && changed) expireLivePage(path)
  return result
}

async function findVersion(path: string, versionId: string): Promise<{ content: Prisma.JsonValue } | null> {
  if (typeof versionId !== 'string' || versionId.length === 0 || versionId.length > 100) return null
  return prisma.pageContentVersion.findFirst({ where: { id: versionId, path }, select: { content: true } })
}

/** Copies a version into the draft. It does not publish. */
export function restoreVersion(path: string, versionId: string, revision: number): Promise<PageActionResult<PageEditorState>> {
  return write(path, revision, async code => {
    const version = await findVersion(path, versionId)
    if (!version) return { ok: false, code: 'not_found', error: 'That version is no longer kept.' }
    const checked = validateLandingContent(version.content, 'draft', path)
    if (!checked.ok) return invalid(checked.issues)
    const state = await prisma.$transaction(async tx => {
      await writeRow(tx, path, revision, { draft: checked.content, draftSavedAt: new Date() })
      return loadState(tx, code)
    })
    return { ok: true, data: state }
  })
}

export async function getVersionContent(path: string, versionId: string): Promise<PageActionResult<LandingContent>> {
  if (!findLandingPage(path)) return NOT_FOUND
  try {
    const version = await findVersion(path, versionId)
    if (!version) return { ok: false, code: 'not_found', error: 'That version is no longer kept.' }
    const checked = validateLandingContent(version.content, 'draft', path)
    if (!checked.ok) return { ok: false, code: 'failed', error: 'That version can no longer be opened.', issues: checked.issues }
    return { ok: true, data: checked.content }
  } catch (err) {
    if (isMissingTable(err)) return { ok: false, code: 'failed', error: SETUP_MISSING }
    console.error(`[page-content] reading a version of ${path} failed`, err instanceof Error ? err.message : 'unknown error')
    return { ok: false, code: 'failed', error: 'That version did not load. Please try again.' }
  }
}
