'use client'

import { discardDraftAction, getVersionContentAction, publishPageAction, restoreVersionAction, revertToCodeAction, saveDraftAction } from '@/app/edit/actions'
import type { LandingContent } from '@/components/landing/types'
import { validateLandingContent } from '@/lib/validators/page-content'
import type { PageActionError, PageActionResult, PageEditorState } from '@/types/page-editor'
import { sameContent } from './ops'
import { clearSending, markSending, type SentSave } from './stash'
import { currentTab } from './tab'
import { acceptPublished, replaceFromServer, setIssues, setStatus, useEditor } from './store'

const get = useEditor.getState

const SAVE_DELAY_MS = 900
// A dropped connection or a busy database usually clears up, so a failed save tries again on a
// widening interval. After the last step it stops and waits for Try again.
const RETRY_MS = [4000, 10000, 30000, 60000]

let timer: ReturnType<typeof setTimeout> | undefined
let retries = 0
let drops = 0
// A save this tab sent without an answer, from this load or the one before a reload of this same
// tab. If it landed, the server's revision moved on without this tab knowing, and the next write
// looks like a conflict. Never another tab's save: recognising one as ours would write over its work.
let unconfirmed: SentSave | null = null
let recoveries = 0
let refresher: (() => Promise<PageEditorState | null>) | null = null

/** The editor page hands over a way to read the page's state from the server again. */
export function setStateRefresher(read: (() => Promise<PageEditorState | null>) | null) {
  refresher = read
}

export function rememberUnconfirmed(sent: SentSave | null) {
  unconfirmed = sent
}

/** The server trims what it stores, so compare against what this content becomes once saved. */
function sameOnServer(stored: LandingContent, mine: LandingContent, path: string): boolean {
  const checked = validateLandingContent(mine, 'draft', path)
  return checked.ok && sameContent(stored, checked.content)
}

/**
 * A conflict may be this tab's own earlier write: a save still in flight when this tab reloaded,
 * or one whose answer was lost, that landed after this load read the page. Read the page again,
 * and take its revision only when the server's draft is exactly something this tab sent (and never
 * heard back about) or already has on screen or as its saved base; saving over it then loses nothing.
 * Anything else, including any doubt, is a real conflict and gets the banner: a false banner costs a
 * reload, a false match would lose another tab's work.
 */
async function recoverOwnWrite(): Promise<boolean> {
  if (!refresher || recoveries >= 2) return false
  const fresh = await refresher()
  if (!fresh?.draft) return false
  const state = get()
  const draft = fresh.draft
  const mine = [state.doc, state.savedDoc, unconfirmed?.content].some(content => content && sameOnServer(draft, content, state.path))
  if (!mine) return false
  recoveries++
  unconfirmed = null
  // What is on screen is saved over it as it stands; nothing is merged. A late save from before a
  // reload is also this tab's kept copy, and its restore offer stays on screen until Alex answers it.
  const level = sameOnServer(draft, state.doc, state.path)
  useEditor.setState({
    code: fresh.code,
    published: fresh.published,
    revision: fresh.revision,
    hasDraft: true,
    draftSavedAt: fresh.draftSavedAt,
    publishedAt: fresh.publishedAt,
    versions: fresh.versions,
    savedDoc: level ? state.doc : state.savedDoc,
    status: level ? 'saved' : 'unsaved',
    statusError: null,
  })
  return true
}

// Every write to the server runs through this chain, so only one is ever in flight and each one
// sends the revision the one before it got back.
let chain: Promise<unknown> = Promise.resolve()
function exclusive<T>(run: () => Promise<T>): Promise<T> {
  const next = chain.then(run, run)
  chain = next.catch(() => undefined)
  return next
}

const DROPPED: PageActionError = { ok: false, code: 'failed', error: 'The connection dropped before the server answered.' }
const MAYBE_SIGNED_OUT = 'The server has not answered for a while. Check the connection; you may also have been signed out.'

async function call<T>(run: () => Promise<PageActionResult<T>>): Promise<PageActionResult<T>> {
  try {
    return await run()
  } catch {
    return DROPPED
  }
}

/**
 * Shows what went wrong. Signed out and changed elsewhere both stop autosave: retrying cannot
 * help until Alex signs in again or reloads, and a retry loop would hide that from him.
 */
function fail(result: PageActionError) {
  if (result.code === 'unauthorized') {
    clearTimeout(timer)
    setStatus('signedout', result.error)
    return
  }
  if (result.code === 'conflict') {
    clearTimeout(timer)
    setStatus('conflict', result.error)
    return
  }
  if (result.code === 'invalid' && result.issues?.length) setIssues(result.issues, true)
  setStatus('error', result.error)
}

export function scheduleSave(delay = SAVE_DELAY_MS) {
  clearTimeout(timer)
  const state = get()
  if (state.status === 'conflict' || state.status === 'signedout' || state.autosaveStopped) return
  timer = setTimeout(() => void saveNow(), delay)
}

/**
 * Saves the draft now if anything changed. Resolves true when the server holds what is on screen.
 * Called by hand (Try again, Cmd S) it always makes one attempt, signed out or not.
 */
export function saveNow(): Promise<boolean> {
  clearTimeout(timer)
  return exclusive(async () => {
    const state = get()
    if (state.status === 'conflict') return false
    if (state.doc === state.savedDoc) {
      if (state.status !== 'saved') setStatus('saved')
      return true
    }
    const doc = state.doc
    const checked = validateLandingContent(doc, 'draft', state.path)
    if (!checked.ok) {
      setIssues(checked.issues, true)
      setStatus('error', checked.issues.length === 1 ? 'One field needs fixing before this can be saved.' : `${checked.issues.length} fields need fixing before this can be saved.`)
      return false
    }
    setStatus('saving')
    const tab = currentTab()
    if (tab) markSending(state.path, tab, state.revision, doc)
    const result = await call(() => saveDraftAction(state.path, doc, state.revision))
    if (result === DROPPED) unconfirmed = { content: doc, revision: state.revision }
    else clearSending(state.path)
    if (!result.ok) {
      if (result.code === 'conflict' && (await recoverOwnWrite())) {
        if (get().doc !== get().savedDoc) scheduleSave(0)
        return get().doc === get().savedDoc
      }
      if (result.code !== 'failed') {
        fail(result)
        return false
      }
      drops = result === DROPPED ? drops + 1 : 0
      if (retries < RETRY_MS.length) {
        setStatus('error', `${result.error} Trying again shortly.`)
        timer = setTimeout(() => void saveNow(), RETRY_MS[retries])
        retries++
      } else {
        useEditor.setState({ autosaveStopped: true })
        setStatus('error', drops >= 2 ? MAYBE_SIGNED_OUT : result.error)
      }
      return false
    }
    retries = 0
    drops = 0
    recoveries = 0
    unconfirmed = null
    const now = get()
    useEditor.setState({
      savedDoc: doc,
      revision: result.data.revision,
      draftSavedAt: result.data.draftSavedAt,
      hasDraft: true,
      status: now.doc === doc ? 'saved' : 'unsaved',
      statusError: null,
      autosaveStopped: false,
    })
    if (now.doc !== doc) scheduleSave(300)
    return now.doc === doc
  })
}

/** Checks the page against the publishing rules, and shows the problems on the fields. */
export function checkForPublish(): boolean {
  const state = get()
  const checked = validateLandingContent(state.doc, 'publish', state.path)
  setIssues(checked.ok ? [] : checked.issues, true)
  return checked.ok
}

/** Rechecks after an edit while problems are on show, so each one clears as soon as it is fixed. */
export function recheckIssues() {
  const state = get()
  if (!state.showIssues) return
  const checked = validateLandingContent(state.doc, 'publish', state.path)
  setIssues(checked.ok ? [] : checked.issues, true)
}

export function publish(note: string): Promise<PageActionResult<PageEditorState>> {
  clearTimeout(timer)
  return exclusive(async () => {
    const state = get()
    const checked = validateLandingContent(state.doc, 'publish', state.path)
    if (!checked.ok) {
      setIssues(checked.issues, true)
      return { ok: false, code: 'invalid', error: 'Some fields need fixing first.', issues: checked.issues } as const
    }
    const doc = state.doc
    const send = () => call(() => publishPageAction(state.path, doc, get().revision, note.trim() || undefined))
    let result = await send()
    if (!result.ok && result.code === 'conflict' && (await recoverOwnWrite())) result = await send()
    if (result.ok) acceptPublished(result.data, doc)
    else fail(result)
    if (get().doc !== doc) scheduleSave(300)
    return result
  })
}

/** Drops the draft. The editor goes back to what visitors see. */
export function discardDraft(): Promise<PageActionResult<PageEditorState>> {
  clearTimeout(timer)
  return exclusive(async () => {
    const state = get()
    const result = await call(() => discardDraftAction(state.path, state.revision))
    if (result.ok) replaceFromServer(result.data, result.data.draft ?? result.data.published ?? result.data.code, 'Draft discarded. The editor shows what visitors see.')
    else fail(result)
    return result
  })
}

/** Visitors see the version in code again. A saved draft stays; with no draft the editor follows visitors back to the code version. */
export async function revertToCode(): Promise<PageActionResult<PageEditorState>> {
  await saveNow()
  return exclusive(async () => {
    const state = get()
    const result = await call(() => revertToCodeAction(state.path, state.revision))
    if (result.ok) {
      const doc = result.data.draft ? state.doc : result.data.code
      replaceFromServer(result.data, doc, result.data.draft ? 'Visitors now see the version in code. Your draft is unchanged.' : 'Visitors now see the version in code, and so does the editor.')
    } else fail(result)
    return result
  })
}

/** Copies a published version into the draft. It does not publish. */
export function restoreVersion(versionId: string): Promise<PageActionResult<PageEditorState>> {
  clearTimeout(timer)
  return exclusive(async () => {
    const state = get()
    const result = await call(() => restoreVersionAction(state.path, versionId, state.revision))
    if (result.ok) replaceFromServer(result.data, result.data.draft ?? state.doc, 'That version is now your draft. Publish it when you are ready.')
    else fail(result)
    return result
  })
}

export function loadVersion(versionId: string): Promise<PageActionResult<LandingContent>> {
  return call(() => getVersionContentAction(get().path, versionId))
}

/** A new page starts with a clean retry count and no save waiting. */
export function resetSaveLoop() {
  clearTimeout(timer)
  retries = 0
  drops = 0
  recoveries = 0
  unconfirmed = null
}
