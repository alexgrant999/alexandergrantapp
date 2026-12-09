'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { PageEditorState } from '@/types/page-editor'
import { Canvas } from './Canvas'
import { CHROME_VARS, formatDateTime, formatTime, ui } from './chrome'
import { addRowBelowFocused, currentCaret, moveFocused } from './commands'
import { HistoryPanel } from './HistoryPanel'
import { LibrarySheet } from './LibrarySheet'
import { PublishPanel } from './PublishPanel'
import { recheckIssues, rememberUnconfirmed, resetSaveLoop, saveNow, scheduleSave, setStateRefresher } from './save'
import { SettingsPanel } from './SettingsPanel'
import { ShortcutsPanel } from './ShortcutsPanel'
import { commit, initEditor, isDirty, openPanel, redo, setChangeListener, undo, useEditor } from './store'
import { clearClaimed, dropSharedSending, findStashOffer, startStashSync, takeSending, type StashOffer } from './stash'
import { claimTab, openTabs } from './tab'
import { TopBar, type PageLink } from './TopBar'
import { closeMenu, setUi, useUi } from './ui'
import { pictureFrom, uploadInto } from './upload'

function typingInForm(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
}

function inTextField(target: EventTarget | null): boolean {
  return typingInForm(target) || (target instanceof HTMLElement && target.isContentEditable)
}

function useEditorKeys() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      const editing = useEditor.getState().view.kind === 'edit'

      if (mod && !event.altKey && key === 'z') {
        // The publish note keeps the browser's own undo; everything else is the page's history.
        if (event.target instanceof HTMLElement && event.target.closest('[data-pe-native-undo]')) return
        event.preventDefault()
        if (event.shiftKey) redo(currentCaret())
        else undo(currentCaret())
        return
      }
      if (mod && !event.altKey && !event.shiftKey && key === 'y') {
        event.preventDefault()
        redo(currentCaret())
        return
      }
      if (mod && !event.altKey && !event.shiftKey && key === 's') {
        event.preventDefault()
        void saveNow()
        return
      }
      if (!editing) return
      if (event.altKey && !mod && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        if (typingInForm(event.target)) return
        if (moveFocused(event.key === 'ArrowUp' ? -1 : 1, event.shiftKey)) event.preventDefault()
        return
      }
      if (mod && !event.altKey && !event.shiftKey && event.key === 'Enter') {
        if (typingInForm(event.target)) return
        if (addRowBelowFocused()) event.preventDefault()
        return
      }
      if (event.key === '?' && !mod && !inTextField(event.target)) {
        event.preventDefault()
        openPanel(useEditor.getState().panel === 'shortcuts' ? null : 'shortcuts')
        return
      }
      if (event.key === 'Escape' && !event.defaultPrevented) {
        if (useUi.getState().menu) closeMenu()
        else if (useUi.getState().linkBar) setUi({ linkBar: null })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

/** Pasting an image with a picture slot selected puts it in the slot. Files dropped anywhere else never open in the tab. */
function usePictureInput() {
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const slot = useEditor.getState().activeShot
      if (!slot || useEditor.getState().view.kind !== 'edit' || inTextField(event.target)) return
      const file = pictureFrom(event.clipboardData)
      if (!file) return
      event.preventDefault()
      void uploadInto(slot, file)
    }
    function onDragOver(event: DragEvent) {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }
    function onDrop(event: DragEvent) {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }
    document.addEventListener('paste', onPaste)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      document.removeEventListener('paste', onPaste)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])
}

// The words take a line of their own on a phone, with the buttons under them.
const NOTICE = 'flex flex-wrap items-center gap-x-4 gap-y-2 border-b-2 border-(--pe-warn) bg-(--pe-panel) px-4 py-3 [&>p]:basis-[26rem]'
const TOP_BAR = 56

function ConflictNotice() {
  return (
    <div role="alert" className={NOTICE}>
      <p className="m-0 min-w-0 flex-1 text-[16px]">
        <span className="font-bold">This page was changed in another tab or window, so this one has stopped saving.</span>{' '}
        <span className="text-(--pe-text-2)">Reload to get the newest version. Changes made here since the last save are kept in this browser and offered back after the reload.</span>
      </p>
      <button
        type="button"
        className={ui.primary}
        onClick={() => {
          allowLeaving = true
          window.location.reload()
        }}
      >
        Reload the page
      </button>
    </div>
  )
}

/** Signed out, or the server stopped answering: nothing is saving, the work is still on screen, and here is how to get it saved. */
function NotSavingNotice({ signedOut }: { signedOut: boolean }) {
  const error = useEditor(s => s.statusError)
  const saving = useEditor(s => s.status === 'saving')
  return (
    <div role="alert" className={NOTICE}>
      <p className="m-0 min-w-0 flex-1 text-[16px]">
        <span className="font-bold">{signedOut ? 'You have been signed out, so your changes are not being saved.' : 'Your changes are not being saved.'}</span>{' '}
        <span className="text-(--pe-text-2)">
          {signedOut ? 'They are still here, and kept in this browser. Sign in again in a new tab, then come back and press Try again.' : `${error ?? 'The server did not answer.'} They are still here, and kept in this browser.`}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <a className={ui.outline} href="/auth/login" target="_blank" rel="noopener">
          Sign in again
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <button type="button" className={ui.primary} aria-disabled={saving || undefined} onClick={() => !saving && void saveNow()}>
          {saving ? 'Saving' : 'Try again'}
        </button>
      </div>
    </div>
  )
}

function StashNotice({ offer, onDone }: { offer: StashOffer; onDone: () => void }) {
  // onDone clears the kept copies the offer was about, either way.
  return (
    <div role="region" aria-label="Unsaved changes found" className={NOTICE}>
      <p className="m-0 min-w-0 flex-1 text-[16px]">
        <span className="font-bold">This browser kept changes to this page from {formatDateTime(offer.savedAt)} that never reached the server.</span>{' '}
        <span className="text-(--pe-text-2)">Restoring puts them in the editor as your draft. Undo takes them back out.</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={ui.primary}
          onClick={() => {
            commit(() => offer.content, { announce: 'Unsaved changes restored. They are being saved now.' })
            onDone()
          }}
        >
          Restore unsaved changes from {formatTime(offer.savedAt)}
        </button>
        <button
          type="button"
          className={ui.outline}
          onClick={onDone}
        >
          Discard them
        </button>
      </div>
    </div>
  )
}

function Notices({ offer, onOfferDone }: { offer: StashOffer | null; onOfferDone: () => void }) {
  const status = useEditor(s => s.status)
  const stopped = useEditor(s => s.autosaveStopped)
  const editing = useEditor(s => s.view.kind === 'edit')
  const notSaving = status === 'signedout' || (stopped && status !== 'conflict')
  const shown = editing && (!!offer || status === 'conflict' || notSaving)
  const box = useRef<HTMLDivElement>(null)

  // Fixed notices sit over the page, so the browser is told to keep focused fields and the caret
  // below them, and a field already under a notice when it appears is brought back into view.
  useLayoutEffect(() => {
    const root = document.documentElement
    const place = () => {
      const height = TOP_BAR + (box.current?.offsetHeight ?? 0)
      root.style.scrollPaddingTop = `${height + 12}px`
      const field = document.activeElement
      if (field instanceof HTMLElement && field.dataset.pePath) {
        const top = field.getBoundingClientRect().top
        if (top < height + 8) window.scrollBy(0, top - height - 24)
      }
    }
    place()
    if (!box.current) return
    const observer = new ResizeObserver(place)
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [shown])

  useEffect(() => () => {
    document.documentElement.style.scrollPaddingTop = ''
  }, [])

  if (!shown) return null
  return (
    <div ref={box} data-pe-chrome className="fixed inset-x-0 top-14 z-[96] grid">
      {status === 'conflict' ? <ConflictNotice /> : null}
      {notSaving ? <NotSavingNotice signedOut={status === 'signedout'} /> : null}
      {offer ? <StashNotice offer={offer} onDone={onOfferDone} /> : null}
    </div>
  )
}

let allowLeaving = false

function Announcer() {
  const message = useEditor(s => s.announcement)
  return (
    <p className="sr-only" aria-live="polite" aria-atomic="true">
      {message}
    </p>
  )
}

function Panels() {
  const panel = useEditor(s => s.panel)
  const library = useUi(s => s.library)
  if (library) return <LibrarySheet />
  if (panel === 'settings') return <SettingsPanel />
  if (panel === 'history') return <HistoryPanel />
  if (panel === 'publish') return <PublishPanel />
  if (panel === 'shortcuts') return <ShortcutsPanel />
  return null
}

/** The whole editor for one landing page. `initial` is the server's state; `pages` feeds the page switcher. */
export function PageEditor({ initial, pages, callMinutes }: { initial: PageEditorState; pages: PageLink[]; callMinutes: number }) {
  const ready = useEditor(s => s.path === initial.path && s.doc !== null)
  const scrollBeforePreview = useRef(0)
  const view = useEditor(s => s.view.kind)

  // Once per page. A publish or revert revalidates on the server, and Next then re-renders this route
  // with a fresh `initial`; the store already holds that state from the action's own answer, and
  // starting over would throw away undo history and open panels.
  const started = useRef<string | null>(null)
  const [offer, setOffer] = useState<StashOffer | null>(null)
  const claimable = useRef<string[]>([])
  const pendingTab = useRef<string | null>(null)
  // This tab's id once claimed (tab.ts); the browser copy is kept only once it is known and any offer is answered.
  const [stashTab, setStashTab] = useState<string | null>(null)
  useLayoutEffect(() => {
    if (started.current === initial.path) return
    started.current = initial.path
    allowLeaving = false
    resetSaveLoop()
    initEditor(initial)
    setOffer(null)
    setStashTab(null)
    dropSharedSending(initial.path)
    const opened = useEditor.getState().doc
    const path = initial.path
    // Only this tab's own unanswered save, and only kept copies that are this tab's own or whose tab
    // has closed, are ever treated as ours. Until the tab is claimed, nothing is.
    void claimTab().then(async tab => {
      if (started.current !== path || !tab) return
      rememberUnconfirmed(takeSending(path, tab))
      const open = await openTabs().catch(() => null)
      if (started.current !== path || !open) return
      const found = findStashOffer(initial, opened, tab, open)
      claimable.current = found.claimable
      setOffer(found.offer)
      if (!found.offer) setStashTab(tab)
      else pendingTab.current = tab
    })
    setUi({ hoverBlock: null, hoverItem: null, hoverShot: null, focusBlock: null, focusItem: null, focusField: null, linkBar: null, menu: null, drag: null, library: null })
  }, [initial])

  useEffect(() => {
    let recheck: ReturnType<typeof setTimeout> | undefined
    setChangeListener(() => {
      scheduleSave()
      clearTimeout(recheck)
      recheck = setTimeout(recheckIssues, 250)
    })
    // No save starts here: one racing the reload could land after the new page has read the draft.
    // The browser copy already holds the changes, and the next load offers them back.
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (allowLeaving || !isDirty()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      setChangeListener(null)
      clearTimeout(recheck)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [])

  // Preview and versions have their own scroll; coming back to editing returns to where Alex was.
  useEffect(() => {
    if (view !== 'edit') return
    const y = scrollBeforePreview.current
    if (y) requestAnimationFrame(() => window.scrollTo({ top: y }))
    return () => {
      scrollBeforePreview.current = window.scrollY
    }
  }, [view])

  // Reading the page's state again goes through the route itself: router.refresh() renders this
  // page on the server and hands it a fresh `initial`, which resolves whoever asked.
  const router = useRouter()
  const waiting = useRef<((state: PageEditorState) => void)[]>([])
  useEffect(() => {
    for (const resolve of waiting.current.splice(0)) resolve(initial)
  }, [initial])
  useEffect(() => {
    setStateRefresher(
      () =>
        new Promise(resolve => {
          const done = (state: PageEditorState | null) => {
            clearTimeout(timeout)
            waiting.current = waiting.current.filter(w => w !== done)
            resolve(state)
          }
          const timeout = setTimeout(() => done(null), 10_000)
          waiting.current.push(done)
          router.refresh()
        }),
    )
    return () => setStateRefresher(null)
  }, [router])

  const answerOffer = () => {
    clearClaimed(claimable.current)
    claimable.current = []
    setOffer(null)
    setStashTab(pendingTab.current)
  }
  // The browser copy starts tracking once any offer of an older copy has been answered, so the
  // offer is never overwritten before Alex has chosen.
  useEffect(() => {
    if (stashTab) return startStashSync(stashTab)
  }, [stashTab])

  useEditorKeys()
  usePictureInput()

  return (
    <div className={ui.root} style={CHROME_VARS} data-page-editor>
      {ready ? (
        <>
          <TopBar pages={pages} />
          <Notices
            offer={offer}
            onOfferDone={answerOffer}
          />
          {/* The page brings its own <main>, so the canvas wrapper stays a plain div. */}
          <div className="pt-14">
            <Canvas callMinutes={callMinutes} />
          </div>
          <Panels />
          <Announcer />
        </>
      ) : (
        <p className="grid min-h-svh place-content-center bg-(--pe-bar) text-[16px] text-(--pe-text-2)" role="status">Opening the editor</p>
      )}
    </div>
  )
}
