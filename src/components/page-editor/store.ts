'use client'

import { create } from 'zustand'
import type { FieldPath, LandingContent } from '@/components/landing/types'
import type { PageEditorState, PageFieldIssue, PageVersionSummary } from '@/types/page-editor'
import type { Caret } from './ops'

/** `signedout` and `conflict` stop autosave until Alex acts; everything else moves on by itself. */
export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error' | 'conflict' | 'signedout'
export type Device = 'desktop' | 'tablet' | 'phone'
export type View = { kind: 'edit' } | { kind: 'preview'; device: Device } | { kind: 'version'; version: PageVersionSummary; content: LandingContent }
export type Panel = 'settings' | 'history' | 'publish' | 'shortcuts' | null
export type Upload = { progress: number; error: string | null; busy: boolean }

type Snapshot = { content: LandingContent; caret: Caret | null }

export type EditorState = {
  path: string
  code: LandingContent
  published: LandingContent | null
  /** The document being edited. */
  doc: LandingContent
  /** What the server holds for this editor: the saved draft, or what visitors see when there is no draft. */
  savedDoc: LandingContent
  revision: number
  hasDraft: boolean
  draftSavedAt: string | null
  publishedAt: string | null
  versions: PageVersionSummary[]

  past: Snapshot[]
  future: Snapshot[]
  /** The field being typed in and when, so a run of typing undoes as one step. */
  typing: { path: FieldPath; at: number } | null
  /** Goes up whenever the document changes other than by typing in the focused field, so every field redraws. */
  epoch: number
  /** Where the caret goes next. The field with this path takes focus and clears it. */
  pendingCaret: Caret | null

  status: SaveStatus
  statusError: string | null
  /** Automatic retries ran out. Nothing saves by itself again until a save by hand succeeds. */
  autosaveStopped: boolean
  issues: PageFieldIssue[]
  /** Issues are shown on the fields once a publish has been tried, and stay until they are fixed. */
  showIssues: boolean

  panel: Panel
  view: View
  /** The picture slot that takes a pasted image. */
  activeShot: FieldPath | null
  uploads: Record<FieldPath, Upload>
  /** One line for screen readers after an action that moves things around. */
  announcement: string
}

const HISTORY_LIMIT = 300
const TYPING_GROUP_MS = 1200

export const useEditor = create<EditorState>()(() => ({
  path: '',
  code: null as unknown as LandingContent,
  published: null,
  doc: null as unknown as LandingContent,
  savedDoc: null as unknown as LandingContent,
  revision: 0,
  hasDraft: false,
  draftSavedAt: null,
  publishedAt: null,
  versions: [],
  past: [],
  future: [],
  typing: null,
  epoch: 0,
  pendingCaret: null,
  status: 'saved',
  statusError: null,
  autosaveStopped: false,
  issues: [],
  showIssues: false,
  panel: null,
  view: { kind: 'edit' },
  activeShot: null,
  uploads: {},
  announcement: '',
}))

/** A change keeps a status that is waiting on Alex (signed out, changed elsewhere); otherwise there is now something to save. */
function afterChange(status: SaveStatus, content: LandingContent, saved: LandingContent): SaveStatus {
  if (status === 'conflict' || status === 'signedout') return status
  return content === saved ? 'saved' : 'unsaved'
}

const get = useEditor.getState
const set = useEditor.setState

/** The editor starts from the draft, else what visitors see, else the version in code. */
export function initEditor(state: PageEditorState) {
  const base = state.published ?? state.code
  const doc = state.draft ?? base
  set({
    path: state.path,
    code: state.code,
    published: state.published,
    doc,
    savedDoc: doc,
    revision: state.revision,
    hasDraft: state.draft !== null,
    draftSavedAt: state.draftSavedAt,
    publishedAt: state.publishedAt,
    versions: state.versions,
    past: [],
    future: [],
    typing: null,
    epoch: get().epoch + 1,
    pendingCaret: null,
    status: 'saved',
    statusError: null,
    autosaveStopped: false,
    issues: [],
    showIssues: false,
    panel: null,
    view: { kind: 'edit' },
    activeShot: null,
    uploads: {},
    announcement: '',
  })
}

type CommitOptions = {
  /** Set when the change is typing in this field. Runs of typing in one field undo together. */
  typing?: FieldPath
  /** Where the caret was before the change, restored on undo. */
  caretBefore?: Caret | null
  /** Where the caret should go after the change. */
  caretAfter?: Caret | null
  announce?: string
}

let onChange: (() => void) | null = null
/** The save loop registers here so every change schedules a save. */
export function setChangeListener(listener: (() => void) | null) {
  onChange = listener
}

export function commit(change: (doc: LandingContent) => LandingContent, options: CommitOptions = {}) {
  const state = get()
  if (state.view.kind !== 'edit') return
  const next = change(state.doc)
  if (next === state.doc) return
  const now = Date.now()
  const grouped = options.typing !== undefined && state.typing?.path === options.typing && now - state.typing.at < TYPING_GROUP_MS && state.future.length === 0
  const past = grouped ? state.past : [...state.past, { content: state.doc, caret: options.caretBefore ?? null }].slice(-HISTORY_LIMIT)
  set({
    doc: next,
    past,
    future: [],
    typing: options.typing !== undefined ? { path: options.typing, at: now } : null,
    epoch: options.typing !== undefined ? state.epoch : state.epoch + 1,
    pendingCaret: options.caretAfter ?? (options.typing !== undefined ? state.pendingCaret : null),
    status: afterChange(state.status, next, state.savedDoc),
    announcement: options.announce ?? state.announcement,
  })
  onChange?.()
}

/** Ends the current typing run, so the next keystroke starts a new undo step. */
export function breakTyping() {
  if (get().typing) set({ typing: null })
}

export function undo(caret: Caret | null) {
  const state = get()
  const prev = state.past[state.past.length - 1]
  if (!prev || state.view.kind !== 'edit') return
  set({
    doc: prev.content,
    past: state.past.slice(0, -1),
    future: [...state.future, { content: state.doc, caret }],
    typing: null,
    epoch: state.epoch + 1,
    pendingCaret: prev.caret,
    status: afterChange(state.status, prev.content, state.savedDoc),
    announcement: 'Undone',
  })
  onChange?.()
}

export function redo(caret: Caret | null) {
  const state = get()
  const next = state.future[state.future.length - 1]
  if (!next || state.view.kind !== 'edit') return
  set({
    doc: next.content,
    past: [...state.past, { content: state.doc, caret }],
    future: state.future.slice(0, -1),
    typing: null,
    epoch: state.epoch + 1,
    pendingCaret: next.caret,
    status: afterChange(state.status, next.content, state.savedDoc),
    announcement: 'Redone',
  })
  onChange?.()
}

export function clearPendingCaret() {
  if (get().pendingCaret) set({ pendingCaret: null })
}

export function focusField(caret: Caret) {
  set({ pendingCaret: caret })
}

export function openPanel(panel: Panel) {
  set({ panel })
}

export function togglePanel(panel: Exclude<Panel, null>) {
  set({ panel: get().panel === panel ? null : panel })
}

export function setView(view: View) {
  set({ view, panel: view.kind === 'edit' ? get().panel : null })
}

export function announce(message: string) {
  // The same sentence twice in a row would not be read again, so clear it first.
  set({ announcement: '' })
  queueMicrotask(() => set({ announcement: message }))
}

export function setActiveShot(path: FieldPath | null) {
  if (get().activeShot !== path) set({ activeShot: path })
}

export function setUpload(path: FieldPath, upload: Upload | null) {
  const uploads = { ...get().uploads }
  if (upload) uploads[path] = upload
  else delete uploads[path]
  set({ uploads })
}

/** The document changed on the server (discard, restore, revert). It becomes the new saved base; undo can still step back over it. */
export function replaceFromServer(state: PageEditorState, doc: LandingContent, announcement: string) {
  const current = get()
  const changed = doc !== current.doc
  set({
    code: state.code,
    published: state.published,
    revision: state.revision,
    hasDraft: state.draft !== null,
    draftSavedAt: state.draftSavedAt,
    publishedAt: state.publishedAt,
    versions: state.versions,
    doc,
    savedDoc: doc,
    past: changed ? [...current.past, { content: current.doc, caret: null }].slice(-HISTORY_LIMIT) : current.past,
    future: changed ? [] : current.future,
    typing: null,
    epoch: current.epoch + 1,
    status: 'saved',
    statusError: null,
    autosaveStopped: false,
    view: { kind: 'edit' },
    announcement,
  })
}

/** After a publish: the server state moves on, and the document stays as it is. */
export function acceptPublished(state: PageEditorState, published: LandingContent) {
  const current = get()
  set({
    code: state.code,
    published: state.published,
    revision: state.revision,
    hasDraft: false,
    draftSavedAt: null,
    publishedAt: state.publishedAt,
    versions: state.versions,
    savedDoc: published,
    status: current.doc === published ? 'saved' : 'unsaved',
    statusError: null,
    autosaveStopped: false,
    issues: [],
    showIssues: false,
  })
}

export function setStatus(status: SaveStatus, statusError: string | null = null) {
  set({ status, statusError })
}

export function setIssues(issues: PageFieldIssue[], show: boolean) {
  set({ issues, showIssues: show })
}

export function isDirty(state: EditorState = get()): boolean {
  return state.doc !== state.savedDoc || state.status === 'saving'
}
