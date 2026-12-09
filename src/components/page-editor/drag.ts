'use client'

import type { PointerEvent as ReactPointerEvent } from 'react'
import { gapToIndex } from './ops'
import { setUi, useUi } from './ui'

type DragOptions = {
  /** The page element being moved. */
  source: HTMLElement
  /** Everything it can be dropped between, in page order, the source included. */
  targets: () => HTMLElement[]
  from: number
  label: string
  container: HTMLElement
  onDrop: (from: number, to: number) => void
  /** Called once the pointer is released, with whether a drag happened, so the handle can skip its click. */
  onEnd: (dragged: boolean) => void
}

const START_DISTANCE = 6
const EDGE = 64
const TOP_BAR = 56

/**
 * Drag to reorder on pointer events: mouse, pen and touch alike. The handle keeps the pointer
 * while dragging, a drop line shows the gap, and the page scrolls when the pointer nears the
 * top or bottom edge. Escape cancels.
 */
export function startDrag(event: ReactPointerEvent<HTMLElement>, options: DragOptions) {
  if (event.button !== 0) return
  const handle = event.currentTarget
  const pointerId = event.pointerId
  const start = { x: event.clientX, y: event.clientY }
  const last = { x: event.clientX, y: event.clientY }
  let dragging = false
  let gap: number | null = null
  let frame = 0
  let finished = false
  handle.setPointerCapture(pointerId)

  function measure() {
    const targets = options.targets()
    if (targets.length === 0) return
    const rects = targets.map(el => el.getBoundingClientRect())
    const gaps = [rects[0].top, ...rects.slice(1).map((r, i) => (rects[i].bottom + r.top) / 2), rects[rects.length - 1].bottom]
    let best = 0
    for (let i = 1; i < gaps.length; i++) if (Math.abs(gaps[i] - last.y) < Math.abs(gaps[best] - last.y)) best = i
    gap = best
    const box = options.container.getBoundingClientRect()
    const left = Math.min(...rects.map(r => r.left))
    const right = Math.max(...rects.map(r => r.right))
    const still = best === options.from || best === options.from + 1
    setUi({
      drag: {
        label: options.label,
        pointer: { x: last.x - box.left, y: last.y - box.top },
        line: still ? null : { top: gaps[best] - box.top, left: left - box.left, width: right - left },
      },
    })
  }

  function tick() {
    const top = TOP_BAR + EDGE
    const bottom = window.innerHeight - EDGE
    if (last.y < top) window.scrollBy(0, -Math.min(28, 4 + (top - last.y) * 0.45))
    else if (last.y > bottom) window.scrollBy(0, Math.min(28, 4 + (last.y - bottom) * 0.45))
    measure()
    frame = requestAnimationFrame(tick)
  }

  function onMove(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    last.x = e.clientX
    last.y = e.clientY
    if (!dragging && Math.hypot(last.x - start.x, last.y - start.y) > START_DISTANCE) {
      dragging = true
      options.source.style.opacity = '0.35'
      document.documentElement.style.cursor = 'grabbing'
      frame = requestAnimationFrame(tick)
    }
  }

  function finish(drop: boolean) {
    if (finished) return
    finished = true
    cancelAnimationFrame(frame)
    handle.removeEventListener('pointermove', onMove)
    handle.removeEventListener('pointerup', onUp)
    handle.removeEventListener('pointercancel', onCancel)
    handle.removeEventListener('lostpointercapture', onCancel)
    window.removeEventListener('keydown', onKey, true)
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
    options.source.style.opacity = ''
    document.documentElement.style.cursor = ''
    if (useUi.getState().drag) setUi({ drag: null })
    if (dragging && drop && gap !== null && gap !== options.from && gap !== options.from + 1) options.onDrop(options.from, gapToIndex(options.from, gap))
    options.onEnd(dragging)
  }

  function onUp(e: PointerEvent) {
    if (e.pointerId === pointerId) finish(true)
  }
  function onCancel() {
    finish(false)
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && dragging) {
      e.preventDefault()
      e.stopPropagation()
      finish(false)
    }
  }

  handle.addEventListener('pointermove', onMove)
  handle.addEventListener('pointerup', onUp)
  handle.addEventListener('pointercancel', onCancel)
  handle.addEventListener('lostpointercapture', onCancel)
  window.addEventListener('keydown', onKey, true)
}
