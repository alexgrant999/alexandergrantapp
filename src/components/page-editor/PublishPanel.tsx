'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, ExternalLink } from 'lucide-react'
import type { FieldPath } from '@/components/landing/types'
import type { PageFieldIssue } from '@/types/page-editor'
import { formatTime, reducedMotion, ui } from './chrome'
import { describePath } from './labels'
import { getAt, parseBlockKey } from './ops'
import { checkForPublish, publish } from './save'
import { Sheet } from './Sheet'
import { announce, focusField, openPanel, setActiveShot, useEditor } from './store'
import { setUi } from './ui'

function scrollToElement(el: Element | null) {
  el?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
}

/**
 * Takes Alex to the field a problem is about: the text itself, a picture slot, a link's address or a page setting.
 * On a narrow screen the sheet covers the page, so it closes first; the Publish button then reads
 * "N to fix" and opens the list again.
 */
export function goToIssue(path: FieldPath) {
  if (window.matchMedia('(max-width: 759px)').matches && path !== 'title' && path !== 'description') {
    openPanel(null)
    announce('Showing the field. The Publish button in the top bar opens the list again.')
  }
  if (path === 'title' || path === 'description') {
    openPanel('settings')
    requestAnimationFrame(() => document.getElementById(`pe-setting-${path}`)?.focus())
    return
  }
  const shot = /^(.*\.(?:image|shot))\.(?:image|alt)$/.exec(path)
  if (shot) {
    const slot = document.querySelector(`[data-pe-shot="${CSS.escape(shot[1])}"]`)
    scrollToElement(slot)
    setActiveShot(shot[1])
    if (path.endsWith('.alt')) requestAnimationFrame(() => document.getElementById(`pe-alt-${shot[1]}`)?.focus())
    else (slot as HTMLElement | null)?.focus({ preventScroll: true })
    return
  }
  const link = /^(.*\.(?:more|link)|related\.\d+)\.(?:href|url)$/.exec(path)
  if (link) {
    const label = document.querySelector<HTMLElement>(`[data-pe-link="${CSS.escape(link[1])}"] [data-pe-path]`)
    scrollToElement(label)
    setUi({ linkBar: link[1] })
    requestAnimationFrame(() => document.getElementById(`pe-href-${link[1]}`)?.focus())
    return
  }
  if (typeof getAt(useEditor.getState().doc, path) === 'string' && document.querySelector(`[data-pe-path="${CSS.escape(path)}"]`)) {
    focusField({ path, offset: 0 })
    return
  }
  // A problem with a whole list or section: go to the closest thing on the page.
  const parts = path.split('.')
  for (let n = parts.length; n > 0; n--) {
    const key = parts.slice(0, n).join('.')
    const el = document.querySelector(`[data-pe-item="${CSS.escape(key)}"]`) ?? (parseBlockKey(key) ? document.querySelector(`[data-pe-block="${CSS.escape(key)}"]`) : null)
    if (el) {
      scrollToElement(el)
      return
    }
  }
}

function IssueList({ issues }: { issues: PageFieldIssue[] }) {
  const doc = useEditor(s => s.doc)
  return (
    <ol className="m-0 mt-3 list-none divide-y divide-(--pe-edge) border-y border-(--pe-edge) p-0">
      {issues.map(issue => (
        <li key={`${issue.path}:${issue.message}`}>
          <button type="button" className="flex min-h-11 w-full items-center gap-3 py-2.5 text-left hover:bg-(--pe-raise) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--pe-pencil)" onClick={() => goToIssue(issue.path)}>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-(--pe-text)">{issue.path ? describePath(doc, issue.path) : 'The whole page'}</span>
              <span className="block text-[15px] text-(--pe-warn)">{issue.message}</span>
            </span>
            <ArrowRight size={18} aria-hidden className="shrink-0 text-(--pe-text-2)" />
          </button>
        </li>
      ))}
    </ol>
  )
}

export function PublishPanel() {
  const issues = useEditor(s => s.issues)
  const status = useEditor(s => s.status)
  const path = useEditor(s => s.path)
  const nothingNew = useEditor(s => !s.hasDraft && s.doc === s.savedDoc)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: true; at: string } | { ok: false; error: string } | null>(null)

  useEffect(() => {
    checkForPublish()
  }, [])

  async function go() {
    if (busy) return
    setBusy(true)
    setResult(null)
    const outcome = await publish(note)
    setBusy(false)
    if (outcome.ok) {
      setNote('')
      setResult({ ok: true, at: outcome.data.publishedAt ?? new Date().toISOString() })
    } else setResult({ ok: false, error: outcome.error })
  }

  return (
    <Sheet title="Publish" onClose={() => openPanel(null)} returnFocusTo="pe-open-publish">
      <div aria-live="polite">
        {result?.ok ? (
          <div className="mb-6 rounded-[3px] border border-(--pe-pencil) p-4">
            <p className="m-0 text-[17px] font-bold">Published at {formatTime(result.at)}. Visitors see it now.</p>
            <a className={`${ui.btn} mt-2 -ml-3 underline underline-offset-4`} href={path} target="_blank" rel="noopener noreferrer">
              Open the live page
              <ExternalLink size={16} aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
        ) : null}
        {result && !result.ok ? <p role="alert" className="m-0 mb-5 text-[16px] font-bold text-(--pe-warn)">{result.error}</p> : null}
      </div>

      {status === 'conflict' ? (
        <p className="m-0 text-[16px] font-bold text-(--pe-warn)">This page was changed in another tab or window. Reload before publishing.</p>
      ) : issues.length > 0 ? (
        <>
          <p className="m-0 text-[17px] font-bold">{issues.length === 1 ? 'One thing to fix first' : `${issues.length} things to fix first`}</p>
          <p className={`${ui.hint} m-0 mt-1`}>Each one is marked on the page. Pick one to go to it. The list clears as you fix them.</p>
          <IssueList issues={issues} />
        </>
      ) : (
        <form onSubmit={event => { event.preventDefault(); void go() }}>
          <p className="m-0 text-[17px] font-bold">{nothingNew ? 'Nothing has changed since the last publish.' : 'Ready to publish.'}</p>
          <p className={`${ui.hint} m-0 mt-1`}>Visitors see this version as soon as you publish. The version they see now is kept in History.</p>
          <label htmlFor="pe-publish-note" className={`${ui.label} mt-6`}>What changed <span className="font-normal text-(--pe-text-2)">(optional)</span></label>
          <textarea id="pe-publish-note" data-pe-native-undo className={`${ui.input} mt-2 resize-y`} rows={3} maxLength={200} value={note} onChange={event => setNote(event.target.value)} placeholder="For example: new opening line, moved the questions up" />
          <button type="submit" className={`${ui.primary} mt-4 w-full`} aria-disabled={busy || undefined}>
            {busy ? 'Publishing' : 'Publish now'}
          </button>
        </form>
      )}
    </Sheet>
  )
}
