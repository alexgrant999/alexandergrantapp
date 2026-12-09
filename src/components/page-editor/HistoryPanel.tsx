'use client'

import { useEffect, useRef, useState } from 'react'
import { Eye, RotateCcw, Trash2 } from 'lucide-react'
import type { PageVersionSummary } from '@/types/page-editor'
import { formatDateTime, ui } from './chrome'
import { discardDraft, loadVersion, revertToCode, saveNow } from './save'
import { isDirty, openPanel, setView, useEditor } from './store'
import { Sheet } from './Sheet'

type Confirming = 'discard' | 'revert' | null

export function HistoryPanel() {
  const versions = useEditor(s => s.versions)
  const publishedAt = useEditor(s => s.publishedAt)
  const published = useEditor(s => s.published)
  const hasDraft = useEditor(s => s.hasDraft)
  const draftSavedAt = useEditor(s => s.draftSavedAt)
  const dirty = useEditor(s => isDirty(s))
  const viewing = useEditor(s => (s.view.kind === 'version' ? s.view.version.id : null))
  const [loading, setLoading] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<Confirming>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  // The confirm replaces the button that opened it, and goes away again, so focus is moved on
  // purpose each time rather than dropping to the page body (where Escape would no longer close this).
  const [focusNext, setFocusNext] = useState<'discard-confirm' | 'revert-confirm' | 'pe-history-discard' | 'pe-history-revert' | 'message' | null>(null)
  const messageRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (!focusNext) return
    if (focusNext === 'message') messageRef.current?.focus()
    else document.getElementById(focusNext)?.focus()
    setFocusNext(null)
  }, [focusNext])

  async function view(version: PageVersionSummary) {
    setLoading(version.id)
    setMessage(null)
    // Save first, so stepping back to editing finds everything where it was.
    await saveNow()
    const result = await loadVersion(version.id)
    setLoading(null)
    if (result.ok) {
      setView({ kind: 'version', version, content: result.data })
      window.scrollTo({ top: 0 })
    } else setMessage({ text: result.error, error: true })
  }

  async function run(action: 'discard' | 'revert') {
    setBusy(true)
    const result = action === 'discard' ? await discardDraft() : await revertToCode()
    setBusy(false)
    setConfirming(null)
    setMessage(result.ok ? { text: action === 'discard' ? 'Draft discarded. The editor shows what visitors see.' : 'Visitors now see the version in the code.', error: false } : { text: result.error, error: true })
    setFocusNext('message')
  }

  const live = published ? (publishedAt ? `Live since ${formatDateTime(publishedAt)}.` : 'Live from the editor.') : 'Visitors see the version in the code.'
  const draft = hasDraft || dirty ? (draftSavedAt && !dirty ? `You have a draft, saved ${formatDateTime(draftSavedAt)}.` : 'You have changes that are not published yet.') : 'No draft. The editor shows what visitors see.'

  return (
    <Sheet title="History" onClose={() => openPanel(null)} returnFocusTo="pe-open-history">
      <div className="grid gap-1 text-[16px]">
        <p className="m-0 font-bold">{live}</p>
        <p className="m-0 text-(--pe-text-2)">{draft}</p>
      </div>

      <h3 className="m-0 mt-7 text-[16px] font-bold">Published versions</h3>
      {versions.length === 0 ? (
        <p className={`${ui.hint} m-0 mt-2`}>Nothing published from the editor yet. Each time you publish, the version is kept here.</p>
      ) : (
        <ol className="m-0 mt-2 list-none divide-y divide-(--pe-edge) border-y border-(--pe-edge) p-0">
          {versions.map(version => (
            <li key={version.id} className="flex items-center gap-3 py-2.5" aria-current={viewing === version.id ? 'true' : undefined}>
              <div className="min-w-0 flex-1">
                <p className="m-0 font-bold">{formatDateTime(version.createdAt)}</p>
                <p className="m-0 text-[15px] break-words text-(--pe-text-2)">{version.note || 'No note'}</p>
              </div>
              <button type="button" className={ui.outline} aria-label={`View the version from ${formatDateTime(version.createdAt)}`} aria-disabled={loading !== null || undefined} onClick={() => loading === null && void view(version)}>
                <Eye size={18} aria-hidden />
                {loading === version.id ? 'Opening' : viewing === version.id ? 'Viewing' : 'View'}
              </button>
            </li>
          ))}
        </ol>
      )}

      <div aria-live="polite" className="mt-4 min-h-6">
        {message ? <p ref={messageRef} tabIndex={-1} className={`m-0 rounded-[2px] text-[15px] font-bold outline-offset-4 focus-visible:outline-2 focus-visible:outline-(--pe-pencil) ${message.error ? 'text-(--pe-warn)' : 'text-(--pe-text)'}`}>{message.text}</p> : null}
      </div>

      <h3 className="m-0 mt-6 text-[16px] font-bold">Start over</h3>
      <div className="mt-3 grid gap-4">
        {confirming === 'discard' ? (
          <div id="discard-confirm" tabIndex={-1} role="group" aria-label="Throw away the draft?" className="rounded-[3px] border border-(--pe-warn) p-4 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--pe-pencil)">
            <p className="m-0 font-bold">Throw away the draft?</p>
            <p className="m-0 mt-1 text-[15px] text-(--pe-text-2)">Every change since the last publish goes, and the editor shows what visitors see now. Visitors are not affected. Undo brings the changes back until you leave this page.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={ui.danger} aria-disabled={busy || undefined} onClick={() => !busy && void run('discard')}>{busy ? 'Discarding' : 'Discard draft'}</button>
              <button type="button" className={ui.btn} onClick={() => { setConfirming(null); setFocusNext('pe-history-discard') }}>Keep it</button>
            </div>
          </div>
        ) : (
          <div>
            <button id="pe-history-discard" type="button" className={ui.outline} aria-disabled={(!hasDraft && !dirty) || undefined} onClick={() => { if (hasDraft || dirty) { setConfirming('discard'); setFocusNext('discard-confirm') } }}>
              <Trash2 size={18} aria-hidden />
              Discard draft
            </button>
            <p className={`${ui.hint} m-0 mt-1`}>{hasDraft || dirty ? 'Go back to what visitors see now.' : 'There is no draft to discard.'}</p>
          </div>
        )}

        {confirming === 'revert' ? (
          <div id="revert-confirm" tabIndex={-1} role="group" aria-label="Put the code version back live?" className="rounded-[3px] border border-(--pe-warn) p-4 outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--pe-pencil)">
            <p className="m-0 font-bold">Put the code version back live?</p>
            <p className="m-0 mt-1 text-[15px] text-(--pe-text-2)">Visitors will see the version in the code again, straight away. What is live now is kept here in History, so you can restore it. {hasDraft || dirty ? 'Your draft is not touched.' : 'The editor will show the code version too.'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={ui.danger} aria-disabled={busy || undefined} onClick={() => !busy && void run('revert')}>{busy ? 'Reverting' : 'Revert to the code version'}</button>
              <button type="button" className={ui.btn} onClick={() => { setConfirming(null); setFocusNext('pe-history-revert') }}>Cancel</button>
            </div>
          </div>
        ) : (
          <div>
            <button id="pe-history-revert" type="button" className={ui.outline} aria-disabled={!published || undefined} onClick={() => { if (published) { setConfirming('revert'); setFocusNext('revert-confirm') } }}>
              <RotateCcw size={18} aria-hidden />
              Revert to the code version
            </button>
            <p className={`${ui.hint} m-0 mt-1`}>{published ? 'Visitors see the page as it is in the code.' : 'Visitors already see the code version.'}</p>
          </div>
        )}
      </div>
    </Sheet>
  )
}
