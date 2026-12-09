'use client'

import { isSafeHref, normalizeInline, parseInline } from '@/components/landing/inline'
import type { InlineNode } from '@/components/landing/types'

/*
 * The bridge between a contenteditable element and the stored text. The DOM is only ever read
 * back into InlineNode[] and written from it; no HTML string goes in or comes out.
 */

type Marks = { bold: boolean; italic: boolean; href: string | null }

// nbsp and newlines turn into single spaces one for one, so text offsets in the DOM and the model agree.
function clean(text: string): string {
  return text.replace(/[ \r\n\t]/g, ' ')
}

function weightIsBold(weight: string): boolean | null {
  if (!weight) return null
  if (weight === 'bold' || weight === 'bolder') return true
  if (weight === 'normal' || weight === 'lighter') return false
  const n = Number(weight)
  return Number.isFinite(n) ? n >= 600 : null
}

function collect(node: Node, marks: Marks, out: InlineNode[]) {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = clean(node.nodeValue ?? '')
    if (!text) return
    let leaf: InlineNode = { type: 'text', text }
    if (marks.italic) leaf = { type: 'italic', children: [leaf] }
    if (marks.bold) leaf = { type: 'bold', children: [leaf] }
    if (marks.href) leaf = { type: 'link', href: marks.href, children: [leaf] }
    out.push(leaf)
    return
  }
  if (!(node instanceof HTMLElement)) return
  const tag = node.tagName
  if (tag === 'BR' || tag === 'SCRIPT' || tag === 'STYLE') return
  const next = { ...marks }
  if (tag === 'B' || tag === 'STRONG') next.bold = true
  if (tag === 'I' || tag === 'EM') next.italic = true
  const weight = weightIsBold(node.style.fontWeight)
  if (weight !== null) next.bold = weight
  if (node.style.fontStyle === 'italic') next.italic = true
  if (node.style.fontStyle === 'normal') next.italic = false
  if (tag === 'A' && !marks.href) {
    const href = node.getAttribute('href') ?? ''
    if (isSafeHref(href)) next.href = href
  }
  // Blocks only appear when the browser sneaks one in; they read as a space between words.
  if ((tag === 'DIV' || tag === 'P') && out.length > 0) out.push({ type: 'text', text: ' ' })
  for (const child of Array.from(node.childNodes)) collect(child, next, out)
}

export function readNodes(root: HTMLElement): InlineNode[] {
  const out: InlineNode[] = []
  for (const child of Array.from(root.childNodes)) collect(child, { bold: false, italic: false, href: null }, out)
  return normalizeInline(out)
}

export function readPlain(root: HTMLElement): string {
  return clean(root.textContent ?? '')
}

function build(nodes: InlineNode[], doc: Document): Node[] {
  return nodes.map(node => {
    if (node.type === 'text') return doc.createTextNode(node.text)
    const el = doc.createElement(node.type === 'bold' ? 'strong' : node.type === 'italic' ? 'em' : 'a')
    if (node.type === 'link') {
      el.className = 'lp-link'
      el.setAttribute('href', node.href)
    }
    el.append(...build(node.children, doc))
    return el
  })
}

/** Draws a field's value into its element, the same tags and classes the live page uses. */
export function writeValue(root: HTMLElement, value: string, rich: boolean) {
  if (!rich) {
    root.textContent = value
    return
  }
  root.replaceChildren(...build(parseInline(value), root.ownerDocument))
}

function textLength(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) return (node.nodeValue ?? '').length
  if (node instanceof HTMLElement && node.tagName === 'BR') return 0
  let n = 0
  for (const child of Array.from(node.childNodes)) n += textLength(child)
  return n
}

/** The caret's text offset inside `root`, or null when the selection is elsewhere. */
export function readCaret(root: HTMLElement): number | null {
  const selection = root.ownerDocument.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  if (!root.contains(range.startContainer)) return null
  const before = root.ownerDocument.createRange()
  before.selectNodeContents(root)
  before.setEnd(range.startContainer, range.startOffset)
  return textLength(before.cloneContents())
}

/** The selection as text offsets inside `root`. */
export function readSelection(root: HTMLElement): { start: number; end: number } | null {
  const selection = root.ownerDocument.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null
  const measure = (container: Node, offset: number) => {
    const r = root.ownerDocument.createRange()
    r.selectNodeContents(root)
    r.setEnd(container, offset)
    return textLength(r.cloneContents())
  }
  return { start: measure(range.startContainer, range.startOffset), end: measure(range.endContainer, range.endOffset) }
}

function locate(root: HTMLElement, offset: number): { node: Node; offset: number } {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let remaining = Math.max(0, offset)
  let last: Text | null = null
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const length = node.data.length
    if (remaining <= length) return { node, offset: remaining }
    remaining -= length
    last = node
  }
  if (last) return { node: last, offset: last.data.length }
  return { node: root, offset: 0 }
}

/** Puts the caret at a text offset inside `root`, clamped to its length. */
export function placeCaret(root: HTMLElement, offset: number) {
  const selection = root.ownerDocument.getSelection()
  if (!selection) return
  const at = locate(root, offset)
  const range = root.ownerDocument.createRange()
  range.setStart(at.node, at.offset)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

export function selectRange(root: HTMLElement, start: number, end: number) {
  const selection = root.ownerDocument.getSelection()
  if (!selection) return
  const a = locate(root, start)
  const b = locate(root, end)
  const range = root.ownerDocument.createRange()
  range.setStart(a.node, a.offset)
  range.setEnd(b.node, b.offset)
  selection.removeAllRanges()
  selection.addRange(range)
}

export function textLengthOf(root: HTMLElement): number {
  return textLength(root)
}

/** The <a> around the caret inside an editable field, if any. */
export function linkAtSelection(root: HTMLElement): HTMLAnchorElement | null {
  const selection = root.ownerDocument.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  let node: Node | null = selection.getRangeAt(0).commonAncestorContainer
  while (node && node !== root) {
    if (node instanceof HTMLAnchorElement) return node
    node = node.parentNode
  }
  return null
}
