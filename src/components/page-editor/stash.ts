'use client'

import type { LandingContent } from '@/components/landing/types'
import { validateLandingContent } from '@/lib/validators/page-content'
import { sameContent } from './ops'
import { useEditor } from './store'

/*
 * Unsaved work kept in this browser, so a reload, a crash or an expired session never loses it.
 * While the page has changes the server does not hold, the current document is written to
 * localStorage under the page's path and this tab's id (see tab.ts), with the revision it was
 * based on and the time. A save that brings the server level with the screen clears it.
 *
 * On the next load a copy is offered back, in the page and never by itself, only when it is this
 * tab's own (a reload, or signing out and in again) or its tab has closed. A copy belonging to
 * another tab that is still open is that tab's work in progress and is left alone.
 */

const PREFIX = 'page-editor:unsaved:'
const WRITE_DELAY_MS = 400

type PageTimes = { path: string; draftSavedAt: string | null; publishedAt: string | null }

export type StashOffer = { content: LandingContent; savedAt: string; revision: number }

export type StashEntry = { key: string; record: unknown }

function keyFor(path: string, tab: string): string {
  return `${PREFIX}${path}:${tab}`
}

function entriesFor(path: string): StashEntry[] {
  const out: StashEntry[] = []
  try {
    const store = window.localStorage
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      // Copies written before copies carried a tab sit under the bare path; their tab is unknown, so they count as closed.
      if (!key || (key !== `${PREFIX}${path}` && !key.startsWith(`${PREFIX}${path}:`))) continue
      try {
        out.push({ key, record: JSON.parse(store.getItem(key) ?? 'null') })
      } catch {
        out.push({ key, record: null })
      }
    }
  } catch {
    // Storage switched off: nothing was kept.
  }
  return out
}

function remove(keys: string[]) {
  try {
    for (const key of keys) window.localStorage.removeItem(key)
  } catch {
    // Nothing to remove.
  }
}

/**
 * Whether one kept copy is worth offering: it must be for this page, still pass the draft rules,
 * be newer than anything the server saved for the page, and differ from what the editor opened with.
 */
export function pickStashOffer(stash: unknown, page: PageTimes, opened: LandingContent): StashOffer | null {
  if (stash === null || typeof stash !== 'object') return null
  const { path, revision, savedAt, content } = stash as Record<string, unknown>
  if (path !== page.path || typeof savedAt !== 'string' || typeof revision !== 'number') return null
  const at = Date.parse(savedAt)
  if (!Number.isFinite(at)) return null
  const serverAt = Math.max(page.draftSavedAt ? Date.parse(page.draftSavedAt) : 0, page.publishedAt ? Date.parse(page.publishedAt) : 0)
  if (at <= serverAt) return null
  const checked = validateLandingContent(content, 'draft', page.path)
  if (!checked.ok || sameContent(checked.content, opened)) return null
  return { content: checked.content, savedAt, revision }
}

export type StashChoice = {
  offer: StashOffer | null
  /** Copies this tab may clear once Alex has answered the offer: its own and those of closed tabs. */
  claimable: string[]
  /** Copies nobody needs: closed tabs' or this tab's that are not worth offering. */
  stale: string[]
}

/**
 * Picks the copy to offer from everything kept for the page. Only this tab's own copies and those of
 * tabs that have closed count; another open tab's copy is never offered, cleared or touched.
 * The newest worth offering wins.
 */
export function chooseStash(entries: StashEntry[], page: PageTimes, opened: LandingContent, me: string, open: Set<string>): StashChoice {
  let best: { offer: StashOffer; at: number } | null = null
  const claimable: string[] = []
  const stale: string[] = []
  for (const { key, record } of entries) {
    const tab = record !== null && typeof record === 'object' ? (record as Record<string, unknown>).tab : undefined
    const owner = typeof tab === 'string' ? tab : null
    if (owner !== null && owner !== me && open.has(owner)) continue
    const offer = pickStashOffer(record, page, opened)
    if (!offer) {
      stale.push(key)
      continue
    }
    claimable.push(key)
    const at = Date.parse(offer.savedAt)
    if (!best || at > best.at) best = { offer, at }
  }
  return { offer: best?.offer ?? null, claimable, stale }
}

export function findStashOffer(page: PageTimes, opened: LandingContent, me: string, open: Set<string>): { offer: StashOffer | null; claimable: string[] } {
  const choice = chooseStash(entriesFor(page.path), page, opened, me, open)
  remove(choice.stale)
  return { offer: choice.offer, claimable: choice.claimable }
}

/** Clears the copies an answered offer was about. */
export function clearClaimed(keys: string[]) {
  remove(keys)
}

/** Keeps this tab's copy in step with the editor until the returned function is called. */
export function startStashSync(tab: string): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    const state = useEditor.getState()
    if (!state.path || state.doc === state.savedDoc) return
    try {
      window.localStorage.setItem(keyFor(state.path, tab), JSON.stringify({ path: state.path, tab, revision: state.revision, savedAt: new Date().toISOString(), content: state.doc }))
    } catch {
      // Full or switched off. The server copy and the leave warning still stand.
    }
  }
  const unsubscribe = useEditor.subscribe((state, prev) => {
    if (!state.path) return
    if (state.doc === state.savedDoc) {
      // Only a save that left nothing outstanding clears it; a failed one keeps the copy.
      if (state.status === 'saved' && (prev.doc !== state.doc || prev.savedDoc !== state.savedDoc || prev.status !== 'saved')) {
        clearTimeout(timer)
        timer = undefined
        remove([keyFor(state.path, tab)])
      }
      return
    }
    if (state.doc !== prev.doc || state.status !== prev.status) {
      clearTimeout(timer)
      timer = setTimeout(flush, WRITE_DELAY_MS)
    }
  })
  // A reload or a closing tab gets the very latest, not the copy from 400ms ago.
  window.addEventListener('pagehide', flush)
  flush()
  return () => {
    unsubscribe()
    window.removeEventListener('pagehide', flush)
    clearTimeout(timer)
  }
}

/*
 * A save that was sent but never answered. It lives in sessionStorage, which only this tab sees and
 * which a reload of this tab keeps, and it carries the tab's id, because a duplicated tab starts with
 * a copy of the original's sessionStorage. Only the tab that wrote it ever reads it back.
 */
const SENDING = 'page-editor:sending:'

export type SentSave = { content: LandingContent; revision: number }

export function markSending(path: string, tab: string, revision: number, content: LandingContent) {
  try {
    window.sessionStorage.setItem(`${SENDING}${path}`, JSON.stringify({ tab, revision, content }))
  } catch {
    // Without storage the in-memory record still covers this page's own life.
  }
}

export function clearSending(path: string) {
  try {
    window.sessionStorage.removeItem(`${SENDING}${path}`)
  } catch {
    // Nothing to clear.
  }
}

/** A sending record, if it was written by tab `me` for this page and still passes the draft rules. */
export function ownSending(record: unknown, path: string, me: string): SentSave | null {
  if (record === null || typeof record !== 'object') return null
  const { tab, revision, content } = record as Record<string, unknown>
  if (tab !== me || typeof revision !== 'number') return null
  const checked = validateLandingContent(content, 'draft', path)
  return checked.ok ? { content: checked.content, revision } : null
}

/** Reads and removes the record a previous load of this same tab left behind, if its save never got an answer. */
export function takeSending(path: string, me: string): SentSave | null {
  try {
    const raw = window.sessionStorage.getItem(`${SENDING}${path}`)
    window.sessionStorage.removeItem(`${SENDING}${path}`)
    return raw ? ownSending(JSON.parse(raw), path, me) : null
  } catch {
    return null
  }
}

/** Old shared records from before records were kept per tab: unreadable by design, so they go. */
export function dropSharedSending(path: string) {
  try {
    window.localStorage.removeItem(`${SENDING}${path}`)
  } catch {
    // Nothing to remove.
  }
}
