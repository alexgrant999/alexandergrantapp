'use client'

import { memo, useEffect, useLayoutEffect, useRef, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import { serializeInline } from '@/components/landing/inline'
import type { FieldKind, FieldPath } from '@/components/landing/types'
import { codec, currentCaret } from './commands'
import { reducedMotion } from './chrome'
import { placeCaret, readCaret, readNodes, readPlain, readSelection, selectRange, textLengthOf, writeValue } from './inline-dom'
import { describePath, placeholderFor } from './labels'
import { getAt, isFlowRow, joinWithNext, joinWithPrevious, pasteLines, removeItem, setField, splitItemPath, splitRow, type Caret } from './ops'
import { breakTyping, clearPendingCaret, commit, redo, undo, useEditor } from './store'
import { setUi } from './ui'

/*
 * One editable string on the page. The element is drawn from the stored value only when the value
 * changed somewhere else (undo, a move, a split); while it holds focus and the change came from
 * typing in it, the DOM is left alone so the caret never jumps.
 */

// In-page marks use `!` so they win over the page's own unlayered `.lp :focus-visible` rule.
const FIELD_CLASS =
  'data-[pe-solo]:block cursor-text rounded-[1px] caret-(--pe-pencil) outline-offset-4! hover:outline-1! hover:outline-dashed! hover:outline-(--pe-edge)! focus:outline-2! focus:outline-solid! focus:outline-(--pe-pencil)! aria-invalid:outline-2! aria-invalid:outline-dashed! aria-invalid:outline-(--pe-warn)! empty:before:pointer-events-none empty:before:text-(--faint) empty:before:content-[attr(data-placeholder)]'

function insertText(text: string) {
  // insertText keeps the browser's own caret handling and fires the input event like typing does.
  document.execCommand('insertText', false, text)
}

function caretFromPoint(x: number, y: number): Range | null {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null }
  if (doc.caretPositionFromPoint) {
    const pos = doc.caretPositionFromPoint(x, y)
    if (!pos) return null
    const range = document.createRange()
    range.setStart(pos.offsetNode, pos.offset)
    return range
  }
  return document.caretRangeFromPoint?.(x, y) ?? null
}

export const EditableField = memo(function EditableField({ path, value, kind }: { path: FieldPath; value: string; kind: FieldKind }) {
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef<string | null>(null)
  const seenEpoch = useRef(-1)
  // The caret before the keystroke, so undo puts it back where a run of typing began.
  const typingStart = useRef<Caret | null>(null)
  const latest = useRef({ path, value, kind })
  latest.current = { path, value, kind }

  const epoch = useEditor(s => s.epoch)
  const pending = useEditor(s => (s.pendingCaret?.path === path ? s.pendingCaret : null))
  const issue = useEditor(s => (s.showIssues ? (s.issues.find(i => i.path === path)?.message ?? null) : null))
  const label = useEditor(s => describePath(s.doc, path))
  const rich = kind === 'rich'

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const forced = seenEpoch.current !== epoch
    seenEpoch.current = epoch
    const focused = el.ownerDocument.activeElement === el
    if (shown.current !== value && (!focused || forced || shown.current === null)) {
      const caret = focused ? readCaret(el) : null
      writeValue(el, value, rich)
      shown.current = value
      if (caret !== null && !pending) placeCaret(el, caret)
    }
    if (pending) {
      el.focus({ preventScroll: true })
      placeCaret(el, pending.offset)
      const box = el.getBoundingClientRect()
      if (box.top < 72 || box.bottom > window.innerHeight - 24) el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
      clearPendingCaret()
    }
  }, [value, rich, epoch, pending])

  // A field that is the only thing in a block element draws as a block: the same lines, one outline
  // round the whole text instead of one per line.
  useLayoutEffect(() => {
    const el = ref.current
    const parent = el?.parentElement
    if (!el || !parent) return
    el.toggleAttribute('data-pe-solo', parent.childNodes.length === 1 && getComputedStyle(parent).display !== 'inline')
  })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onBeforeInput = (event: InputEvent) => {
      const type = event.inputType
      if (type === 'historyUndo' || type === 'historyRedo') {
        event.preventDefault()
        if (type === 'historyUndo') undo(currentCaret())
        else redo(currentCaret())
        return
      }
      if (type.startsWith('format')) {
        if (!(latest.current.kind === 'rich' && (type === 'formatBold' || type === 'formatItalic'))) event.preventDefault()
        return
      }
      if (type === 'insertParagraph' || type === 'insertLineBreak') {
        // Phones send Enter here rather than as a key press.
        event.preventDefault()
        if (type === 'insertParagraph' && isFlowRow(latest.current.path)) split()
        return
      }
      if (type === 'insertFromDrop' || type === 'insertLink') {
        event.preventDefault()
        return
      }
      if (!typingStart.current) typingStart.current = caretBefore()
    }
    el.addEventListener('beforeinput', onBeforeInput)
    return () => el.removeEventListener('beforeinput', onBeforeInput)
  }, [])

  function caretBefore(): Caret {
    return { path: latest.current.path, offset: (ref.current && readCaret(ref.current)) ?? 0 }
  }

  function onInput() {
    const el = ref.current
    if (!el) return
    if (readPlain(el) === '' && el.childNodes.length > 0) el.replaceChildren()
    const next = rich ? serializeInline(readNodes(el)) : readPlain(el)
    // The browser's own formatting writes <b>, <i>, styled spans and bare links. Redraw those as the
    // page draws them (<strong>, <em>, a.lp-link) so the field looks exactly like the live page, keeping the selection.
    if (rich && el.querySelector('b, i, span, font, div, p, u, s, strike, sub, sup, a:not(.lp-link)')) {
      const selection = readSelection(el)
      writeValue(el, next, true)
      if (selection) selectRange(el, selection.start, selection.end)
    }
    shown.current = next
    if (getAt(useEditor.getState().doc, path) === undefined) return
    commit(doc => setField(doc, path, next), { typing: path, caretBefore: typingStart.current ?? caretBefore() })
    typingStart.current = null
  }

  function deleteSelection(el: HTMLElement) {
    const selection = readSelection(el)
    if (selection && selection.start !== selection.end) document.execCommand('delete')
  }

  // Reads only refs: the beforeinput listener holding it is attached once.
  function split() {
    const el = ref.current
    if (!el) return
    const at = latest.current.path
    deleteSelection(el)
    const offset = readCaret(el) ?? 0
    const result = splitRow(useEditor.getState().doc, at, offset, codec)
    commit(() => result.content, { caretBefore: { path: at, offset }, caretAfter: result.caret })
  }

  function onKeyDown(event: KeyboardEvent<HTMLSpanElement>) {
    const el = ref.current
    if (!el || event.nativeEvent.isComposing) return
    const mod = event.metaKey || event.ctrlKey
    const flow = isFlowRow(path)

    if (event.key === 'Enter' && !mod && !event.altKey) {
      event.preventDefault()
      if (flow && !event.shiftKey) split()
      return
    }
    if (mod && !event.altKey && !event.shiftKey) {
      const key = event.key.toLowerCase()
      if (key === 'b' || key === 'i') {
        event.preventDefault()
        if (rich) {
          document.execCommand(key === 'b' ? 'bold' : 'italic')
          breakTyping()
        }
        return
      }
      if (key === 'u') {
        event.preventDefault()
        return
      }
      if (key === 'k') {
        event.preventDefault()
        if (rich) window.dispatchEvent(new CustomEvent('pe-link-edit'))
        else {
          const link = el.closest<HTMLElement>('[data-pe-link]')?.dataset.peLink
          if (link) {
            setUi({ linkBar: link })
            window.dispatchEvent(new CustomEvent('pe-link-bar-focus'))
          }
        }
        return
      }
    }
    if (flow && !mod && !event.altKey && (event.key === 'Backspace' || event.key === 'Delete')) {
      const selection = readSelection(el)
      if (!selection || selection.start !== selection.end) return
      const state = useEditor.getState()
      if (event.key === 'Backspace' && selection.start === 0) {
        const joined = joinWithPrevious(state.doc, path, codec)
        if (joined) {
          event.preventDefault()
          commit(() => joined.content, { caretBefore: { path, offset: 0 }, caretAfter: joined.caret })
          return
        }
        // The first row, empty, with rows after it: Backspace takes it away.
        const item = splitItemPath(path)
        const list = item ? getAt(state.doc, item.list) : null
        if (item && Array.isArray(list) && list.length > 1 && readPlain(el) === '') {
          event.preventDefault()
          commit(doc => removeItem(doc, item.list, item.index), { caretBefore: { path, offset: 0 }, caretAfter: { path, offset: 0 } })
        }
        return
      }
      if (event.key === 'Delete' && selection.start === textLengthOf(el)) {
        const joined = joinWithNext(state.doc, path, codec)
        if (joined) {
          event.preventDefault()
          commit(() => joined.content, { caretBefore: { path, offset: selection.start }, caretAfter: joined.caret })
        }
      }
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      const item = el.closest<HTMLElement>('[data-pe-item]')?.dataset.peItem
      const block = el.closest<HTMLElement>('[data-pe-block]')?.dataset.peBlock
      if (item) setUi({ focusItem: item, focusHandle: { kind: 'item', key: item } })
      else if (block) setUi({ focusBlock: block, focusHandle: { kind: 'block', key: block } })
      else el.blur()
      return
    }
  }

  function onPaste(event: ClipboardEvent<HTMLSpanElement>) {
    event.preventDefault()
    const el = ref.current
    const text = event.clipboardData.getData('text/plain')
    if (!el || !text) return
    const lines = text.split(/\r?\n/)
    if (isFlowRow(path) && lines.filter(line => line.trim()).length > 1) {
      deleteSelection(el)
      const offset = readCaret(el) ?? 0
      const result = pasteLines(useEditor.getState().doc, path, offset, lines, codec)
      commit(() => result.content, { caretBefore: { path, offset }, caretAfter: result.caret, announce: 'Pasted as separate rows.' })
      return
    }
    breakTyping()
    typingStart.current = caretBefore()
    insertText(text.replace(/\s*[\r\n]+\s*/g, ' '))
    breakTyping()
  }

  function onDrop(event: DragEvent<HTMLSpanElement>) {
    event.preventDefault()
    const el = ref.current
    const text = event.dataTransfer.getData('text/plain')
    if (!el || !text) return
    const range = caretFromPoint(event.clientX, event.clientY)
    el.focus()
    if (range && el.contains(range.startContainer)) {
      const selection = document.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
    }
    breakTyping()
    insertText(text.replace(/\s+/g, ' '))
    breakTyping()
  }

  function onBlur() {
    const el = ref.current
    typingStart.current = null
    breakTyping()
    // A change that arrived while this field had focus is drawn now.
    if (el && shown.current !== latest.current.value) {
      writeValue(el, latest.current.value, latest.current.kind === 'rich')
      shown.current = latest.current.value
    }
  }

  return (
    <span
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="false"
      aria-label={issue ? `${label}. ${issue}` : label}
      aria-invalid={issue ? true : undefined}
      spellCheck
      data-pe-path={path}
      data-pe-kind={kind}
      data-placeholder={placeholderFor(path)}
      className={FIELD_CLASS}
      onInput={onInput}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onDrop={onDrop}
      onDragOver={event => event.preventDefault()}
      onBlur={onBlur}
    />
  )
})
