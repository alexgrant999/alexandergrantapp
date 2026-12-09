'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { LandingFrame, LandingView, publicRenderers } from '@/components/landing/LandingView'
import type { LandingRenderers } from '@/components/landing/types'
import { formatDateTime, ui } from './chrome'
import { CanvasContext, Overlay } from './Overlay'
import { PreviewFrame } from './PreviewFrame'
import { BookingStill, editorRenderers } from './renderers'
import { restoreVersion } from './save'
import { setActiveShot, setView, useEditor, type Device } from './store'
import { bumpLayout, setUi, useUi } from './ui'

const WIDTHS: Record<Device, number | null> = { desktop: null, tablet: 834, phone: 390 }

// Links on the page go nowhere while editing, and their own click handlers (analytics) do not run.
function stopNavigation(event: MouseEvent<HTMLElement>) {
  const target = event.target as Element
  if (target.closest('a') && !target.closest('[data-pe-chrome]')) {
    event.preventDefault()
    event.stopPropagation()
  }
}

/** The page being edited: the real markup and styles, with editable fields, and the tools laid over it. */
function EditCanvas({ callMinutes }: { callMinutes: number }) {
  const container = useRef<HTMLDivElement>(null)
  const doc = useEditor(s => s.doc)
  const renderers = useMemo(() => editorRenderers(callMinutes), [callMinutes])
  const pointer = useRef<{ x: number; y: number; target: Element } | null>(null)
  const frame = useRef(0)

  // The page's own links (skip link, wordmark, Book a call, the hero buttons, WhatsApp, email,
  // related links) go nowhere while editing, so they leave the Tab order. Text fields stay in it.
  useLayoutEffect(() => {
    for (const link of Array.from(container.current?.querySelectorAll<HTMLAnchorElement>('.lp a') ?? [])) {
      if (link.tabIndex !== -1 && !link.closest('[data-pe-path]')) link.tabIndex = -1
    }
  })

  // The tools measure the page; they measure again whenever its size changes (fonts, pictures, the window).
  useEffect(() => {
    const root = container.current
    if (!root) return
    const observer = new ResizeObserver(() => bumpLayout())
    observer.observe(root)
    void document.fonts?.ready.then(() => bumpLayout())
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    function onFocusIn(event: FocusEvent) {
      const root = container.current
      const target = event.target as HTMLElement
      if (!root?.contains(target)) {
        // Focus went to the top bar or a panel: no field is being typed in any more.
        if (useUi.getState().focusField) setUi({ focusField: null })
        return
      }
      if (target.closest('[data-pe-chrome]')) return
      const link = target.closest<HTMLElement>('[data-pe-link]')?.dataset.peLink ?? null
      const linkBar = useUi.getState().linkBar
      setUi({
        focusBlock: target.closest<HTMLElement>('[data-pe-block]')?.dataset.peBlock ?? null,
        focusItem: target.closest<HTMLElement>('[data-pe-item]')?.dataset.peItem ?? null,
        focusField: target.dataset.pePath ?? null,
        linkBar: link ?? (linkBar && target.dataset.pePath ? null : linkBar),
      })
      if (!target.closest('[data-pe-shot]')) setActiveShot(null)
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [])

  function track() {
    frame.current = 0
    const root = container.current
    const at = pointer.current
    if (!root || !at || useUi.getState().drag) return
    if (at.target.closest('[data-pe-chrome]')) return
    let item: string | null = null
    let area = Infinity
    // Rows are found by position, so the pointer can travel left into the gutter to reach a row's handle.
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-pe-item]'))) {
      const r = el.getBoundingClientRect()
      if (at.y >= r.top - 4 && at.y <= r.bottom + 4 && at.x >= r.left - 64 && at.x <= r.right + 8 && r.width * r.height < area) {
        area = r.width * r.height
        item = el.dataset.peItem ?? null
      }
    }
    setUi({
      hoverBlock: at.target.closest<HTMLElement>('[data-pe-block]')?.dataset.peBlock ?? null,
      hoverItem: item,
      hoverShot: at.target.closest<HTMLElement>('[data-pe-shot]')?.dataset.peShot ?? null,
    })
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') return
    pointer.current = { x: event.clientX, y: event.clientY, target: event.target as Element }
    if (!frame.current) frame.current = requestAnimationFrame(track)
  }

  return (
    <CanvasContext.Provider value={container}>
      <div
        ref={container}
        className="relative"
        onClickCapture={stopNavigation}
        onSubmitCapture={event => event.preventDefault()}
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          if (!useUi.getState().drag) setUi({ hoverBlock: null, hoverItem: null, hoverShot: null })
        }}
      >
        <LandingFrame>
          <LandingView content={doc} render={renderers} callMinutes={callMinutes} />
        </LandingFrame>
        <Overlay />
      </div>
    </CanvasContext.Provider>
  )
}

function readOnly(callMinutes: number): LandingRenderers {
  return { ...publicRenderers, booking: () => <BookingStill callMinutes={callMinutes} /> }
}

/** A published version, read only, with the way back and the way to restore it. */
function VersionCanvas({ callMinutes }: { callMinutes: number }) {
  const view = useEditor(s => s.view)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const renderers = useMemo(() => readOnly(callMinutes), [callMinutes])
  if (view.kind !== 'version') return null

  async function restore(id: string) {
    setBusy(true)
    setError(null)
    const result = await restoreVersion(id)
    setBusy(false)
    if (!result.ok) setError(result.error)
    // The banner goes with the version view; focus lands on History, where the versions are.
    else requestAnimationFrame(() => document.getElementById('pe-open-history')?.focus())
  }

  return (
    <>
      <div data-pe-chrome className="fixed inset-x-0 top-14 z-[95] border-b border-(--pe-edge) bg-(--pe-panel) px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="m-0 min-w-0 flex-1 text-[16px]" aria-live="polite">
            <span className="font-bold">Viewing the version published {formatDateTime(view.version.createdAt)}.</span>{' '}
            <span className="text-(--pe-text-2)">{view.version.note ? `Note: ${view.version.note}. ` : ''}Nothing here can be edited.</span>
          </p>
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] text-(--pe-text-2)">It replaces your draft. Undo brings the draft back.</span>
              <button id="pe-restore-confirm" type="button" className={ui.primary} aria-disabled={busy || undefined} onClick={() => !busy && void restore(view.version.id)}>{busy ? 'Restoring' : 'Restore into draft'}</button>
              <button type="button" className={ui.btn} onClick={() => { setConfirming(false); requestAnimationFrame(() => document.getElementById('pe-restore-open')?.focus()) }}>Cancel</button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button id="pe-restore-open" type="button" className={ui.outline} onClick={() => { setConfirming(true); requestAnimationFrame(() => document.getElementById('pe-restore-confirm')?.focus()) }}>Restore into draft</button>
              <button type="button" className={ui.btn} onClick={() => { setView({ kind: 'edit' }); requestAnimationFrame(() => document.getElementById('pe-open-history')?.focus()) }}>Back to editing</button>
            </div>
          )}
        </div>
        {error ? <p role="alert" className="m-0 mt-2 text-[15px] font-bold text-(--pe-warn)">{error}</p> : null}
      </div>
      <div className="pt-[76px]" onClickCapture={stopNavigation} onSubmitCapture={event => event.preventDefault()} inert>
        <LandingFrame>
          <LandingView content={view.content} render={renderers} callMinutes={callMinutes} />
        </LandingFrame>
      </div>
    </>
  )
}

/** The page as visitors see it, at a chosen width, with no editing tools. */
function PreviewCanvas({ callMinutes, device }: { callMinutes: number; device: Device }) {
  const doc = useEditor(s => s.doc)
  const renderers = useMemo(() => readOnly(callMinutes), [callMinutes])
  const width = WIDTHS[device]
  return (
    <div className="fixed inset-x-0 top-14 bottom-0 flex justify-center bg-(--pe-ink)">
      <div className="h-full" style={{ width: width === null ? '100%' : `min(${width}px, 100%)` }}>
        <PreviewFrame key={device} width={width} title={`Preview at ${device} width`}>
          <LandingFrame>
            <LandingView content={doc} render={renderers} callMinutes={callMinutes} />
          </LandingFrame>
        </PreviewFrame>
      </div>
    </div>
  )
}

export function Canvas({ callMinutes }: { callMinutes: number }) {
  const view = useEditor(s => s.view)
  if (view.kind === 'preview') return <PreviewCanvas callMinutes={callMinutes} device={view.device} />
  if (view.kind === 'version') return <VersionCanvas callMinutes={callMinutes} />
  return <EditCanvas callMinutes={callMinutes} />
}
