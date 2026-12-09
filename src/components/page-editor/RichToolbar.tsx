'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Bold, Italic, Link2, Unlink } from 'lucide-react'
import { isSafeHref } from '@/components/landing/inline'
import { ui, useModKey } from './chrome'
import { linkAtSelection } from './inline-dom'
import { breakTyping } from './store'

type Place = { top: number; left: number }
type State = { field: HTMLElement; place: Place; bold: boolean; italic: boolean; link: HTMLAnchorElement | null; collapsed: boolean }

const BAR_HEIGHT = 52
const TOP_BAR = 56

function richFieldOf(node: Node | null): HTMLElement | null {
  const el = node instanceof Element ? node : node?.parentElement
  return el?.closest<HTMLElement>('[data-pe-kind="rich"]') ?? null
}

function measure(): State | null {
  const selection = document.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  const field = richFieldOf(range.commonAncestorContainer)
  if (!field || document.activeElement !== field) return null
  const link = linkAtSelection(field)
  if (range.collapsed && !link) return null
  const rect = (range.collapsed && link ? link : range).getBoundingClientRect()
  const top = rect.top - BAR_HEIGHT - 8 < TOP_BAR + 8 ? rect.bottom + 8 : rect.top - BAR_HEIGHT - 8
  const left = Math.min(Math.max(8, rect.left + rect.width / 2 - 150), window.innerWidth - 316)
  return { field, place: { top, left }, bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), link, collapsed: range.collapsed }
}

/**
 * The floating bar over selected words in a rich field: bold, italic and links. Buttons keep the
 * selection by never taking focus on press; the address box saves the selection and puts it back.
 */
export function RichToolbar() {
  const [state, setState] = useState<State | null>(null)
  const [editing, setEditing] = useState<{ field: HTMLElement; range: Range; link: HTMLAnchorElement | null; place: Place } | null>(null)
  const [href, setHref] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const mod = useModKey()

  useEffect(() => {
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setState(measure()))
    }
    document.addEventListener('selectionchange', update)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('selectionchange', update)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  function openLink() {
    const selection = document.getSelection()
    const current = measure()
    if (!selection || selection.rangeCount === 0 || !current) return
    if (current.collapsed && !current.link) return
    setEditing({ field: current.field, range: selection.getRangeAt(0).cloneRange(), link: current.link, place: current.place })
    setHref(current.link?.getAttribute('href') ?? '')
    setProblem(null)
  }

  useEffect(() => {
    const onRequest = () => openLink()
    window.addEventListener('pe-link-edit', onRequest)
    return () => window.removeEventListener('pe-link-edit', onRequest)
  }, [])

  useEffect(() => {
    if (editing) input.current?.focus()
  }, [editing])

  function restore(target: { field: HTMLElement; range: Range; link: HTMLAnchorElement | null }) {
    target.field.focus({ preventScroll: true })
    const selection = document.getSelection()
    selection?.removeAllRanges()
    if (target.link && target.field.contains(target.link)) {
      const whole = document.createRange()
      whole.selectNodeContents(target.link)
      selection?.addRange(whole)
    } else selection?.addRange(target.range)
  }

  function apply(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    const value = href.trim()
    if (!isSafeHref(value)) {
      setProblem('Link to a page on this site (/page), or an https://, mailto: or tel: address.')
      return
    }
    restore(editing)
    breakTyping()
    document.execCommand('createLink', false, value)
    breakTyping()
    setEditing(null)
  }

  function unlink(target: { field: HTMLElement; range: Range; link: HTMLAnchorElement | null }) {
    restore(target)
    breakTyping()
    document.execCommand('unlink')
    breakTyping()
    setEditing(null)
  }

  function format(command: 'bold' | 'italic') {
    breakTyping()
    document.execCommand(command)
    breakTyping()
    setState(measure())
  }

  if (editing) {
    return (
      <form
        data-pe-chrome
        onSubmit={apply}
        className={`${ui.panel} pointer-events-auto fixed z-40 flex w-[min(460px,calc(100vw-16px))] flex-wrap items-end gap-2 p-2.5`}
        style={{ top: editing.place.top, left: Math.min(editing.place.left, window.innerWidth - 468) }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            restore(editing)
            setEditing(null)
          }
        }}
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="pe-inline-href" className={ui.label}>Link to</label>
          <input
            ref={input}
            id="pe-inline-href"
            className={`${ui.input} mt-1.5`}
            value={href}
            inputMode="url"
            spellCheck={false}
            placeholder="/page or https://"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? 'pe-inline-href-note' : undefined}
            onChange={event => {
              setHref(event.target.value)
              setProblem(null)
            }}
          />
        </div>
        <button type="submit" className={ui.primary}>{editing.link ? 'Update' : 'Add link'}</button>
        {editing.link ? (
          <button type="button" className={ui.outline} onClick={() => unlink(editing)}>
            <Unlink size={18} aria-hidden />
            Remove
          </button>
        ) : null}
        {problem ? <p id="pe-inline-href-note" className="m-0 w-full text-[15px] text-(--pe-warn)">{problem}</p> : null}
      </form>
    )
  }

  if (!state) return null
  return (
    <div
      data-pe-chrome
      role="toolbar"
      aria-label="Text style"
      className={`${ui.panel} pointer-events-auto fixed z-40 flex items-center gap-1 p-1`}
      style={state.place}
      onPointerDown={event => event.preventDefault()}
    >
      {!state.collapsed ? (
        <>
          <button type="button" className={ui.iconBtn} aria-pressed={state.bold} aria-label={`Bold (${mod} B)`} title={`Bold (${mod} B)`} onClick={() => format('bold')}>
            <Bold size={18} aria-hidden />
          </button>
          <button type="button" className={ui.iconBtn} aria-pressed={state.italic} aria-label={`Italic (${mod} I)`} title={`Italic (${mod} I)`} onClick={() => format('italic')}>
            <Italic size={18} aria-hidden />
          </button>
        </>
      ) : null}
      {state.link ? (
        <>
          <span className="max-w-[200px] truncate px-2 text-[15px] text-(--pe-text-2)" title={state.link.getAttribute('href') ?? ''}>{state.link.getAttribute('href')}</span>
          <button type="button" className={ui.btn} onClick={openLink}>
            <Link2 size={18} aria-hidden />
            Edit link
          </button>
          <button type="button" className={ui.iconBtn} aria-label="Remove link" title="Remove link" onClick={() => {
            const selection = document.getSelection()
            if (state.link && selection && selection.rangeCount > 0) unlink({ field: state.field, range: selection.getRangeAt(0).cloneRange(), link: state.link })
          }}>
            <Unlink size={18} aria-hidden />
          </button>
        </>
      ) : (
        <button type="button" className={ui.iconBtn} aria-label={`Link (${mod} K)`} title={`Link (${mod} K)`} onClick={openLink}>
          <Link2 size={18} aria-hidden />
        </button>
      )}
    </div>
  )
}
