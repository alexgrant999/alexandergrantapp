'use client'

import { parseInline, serializeInline } from '@/components/landing/inline'
import type { BlockRef, FieldPath, LandingContent, Proof } from '@/components/landing/types'
import { describePath } from './labels'
import { readCaret } from './inline-dom'
import {
  addPart, blockKey, bodyRun, changeSectionKind, duplicateSection, emptyShot, getAt, insertItem, insertSection, listKindOf,
  moveBlock, moveItem, newRow, newSection, parseBlockKey, refAtRun, removeItem, removePart, removeSection, runIndexOf,
  sectionAt, SECTION_KINDS, splitItemPath, type Caret, type InlineCodec, type ListKind, type SectionKind,
} from './ops'
import { announce, commit, setActiveShot, useEditor } from './store'
import { setUi } from './ui'

export const codec: InlineCodec = { parse: parseInline, serialize: serializeInline }

const doc = () => useEditor.getState().doc

/** The field holding focus and where its caret is. */
export function currentCaret(): Caret | null {
  const el = document.activeElement
  if (!(el instanceof HTMLElement) || !el.dataset.pePath) return null
  return { path: el.dataset.pePath, offset: readCaret(el) ?? 0 }
}

function remap(path: FieldPath, from: string, to: string): FieldPath | null {
  if (path === from) return to
  if (path.startsWith(`${from}.`)) return `${to}${path.slice(from.length)}`
  return null
}

export function blockLabel(content: LandingContent, ref: BlockRef): string {
  if (ref.kind === 'proofs') return 'Client stories'
  const section = sectionAt(content, ref)
  return section?.heading.trim() ? `“${section.heading.trim()}”` : `Section ${runIndexOf(content, ref) + 1}`
}

export function firstFieldOfRow(listPath: FieldPath, index: number): FieldPath {
  const kind = listKindOf(listPath)
  if (kind === 'steps' || kind === 'faq') return `${listPath}.${index}.0`
  if (kind === 'proofs') return `proofs.${index}.name`
  if (kind === 'related') return `related.${index}.label`
  return `${listPath}.${index}`
}

// ---------------------------------------------------------------- blocks

/** Moves a block to a run index. Focus and handle selection follow it. */
export function moveBlockTo(from: number, to: number, how: 'drag' | 'key' | 'menu') {
  const content = doc()
  const ref = refAtRun(content, from)
  if (!ref) return
  const next = moveBlock(content, from, to)
  if (next === content) return
  const moved = refAtRun(next, to)
  if (!moved) return
  const caret = currentCaret()
  const oldKey = blockKey(ref)
  const newKey = blockKey(moved)
  const followed = caret && ref.kind === 'section' ? remap(caret.path, oldKey, newKey) : null
  const total = bodyRun(next).length
  commit(() => next, {
    caretBefore: caret,
    caretAfter: followed ? { path: followed, offset: caret?.offset ?? 0 } : null,
    announce: `${blockLabel(next, moved)} moved to place ${to + 1} of ${total}.`,
  })
  // The handle follows the block to its new place, so a second Alt and arrow keeps going.
  if (!followed && how !== 'drag') setUi({ focusBlock: newKey, focusItem: null, hoverBlock: null, focusHandle: { kind: 'block', key: newKey } })
  if (how === 'drag') setUi({ focusBlock: newKey, hoverBlock: null })
}

export function moveBlockBy(key: string, delta: -1 | 1, how: 'key' | 'menu') {
  const ref = parseBlockKey(key)
  if (!ref) return
  const content = doc()
  const from = runIndexOf(content, ref)
  const to = from + delta
  if (to < 0 || to >= bodyRun(content).length) {
    announce(delta < 0 ? 'Already at the top.' : 'Already at the bottom.')
    return
  }
  moveBlockTo(from, to, how)
}

export function addSection(gap: number, kind: SectionKind) {
  const content = doc()
  const next = insertSection(content, gap, newSection(kind))
  const ref = refAtRun(next, gap)
  if (!ref || ref.kind === 'proofs') return
  const label = SECTION_KINDS.find(k => k.kind === kind)?.label.toLowerCase() ?? 'section'
  commit(() => next, { caretBefore: currentCaret(), caretAfter: { path: `${blockKey(ref)}.heading`, offset: 0 }, announce: `New ${label} section added. Type its heading.` })
}

export function duplicateBlock(key: string) {
  const ref = parseBlockKey(key)
  if (!ref || ref.kind === 'proofs') return
  const content = doc()
  const next = duplicateSection(content, ref)
  const copy = refAtRun(next, runIndexOf(content, ref) + 1)
  commit(() => next, { caretBefore: currentCaret(), caretAfter: copy ? { path: `${blockKey(copy)}.heading`, offset: 0 } : null, announce: 'Section copied below itself.' })
}

export function deleteBlock(key: string) {
  const ref = parseBlockKey(key)
  if (!ref || ref.kind === 'proofs') return
  const content = doc()
  const name = blockLabel(content, ref)
  // Deleted from its menu there is no caret, so undo puts one in the section's heading.
  commit(c => removeSection(c, ref), { caretBefore: currentCaret() ?? { path: `${key}.heading`, offset: 0 }, announce: `${name} deleted. Undo brings it back.` })
  setUi({ menu: null, hoverBlock: null, focusBlock: null })
}

export function changeKind(key: string, kind: SectionKind) {
  const ref = parseBlockKey(key)
  if (!ref) return
  const label = SECTION_KINDS.find(k => k.kind === kind)?.label ?? kind
  commit(c => changeSectionKind(c, ref, kind, codec), { caretBefore: currentCaret(), announce: `Section changed to ${label.toLowerCase()}.` })
}

export function addSectionPart(key: string, part: 'intro' | 'more' | 'image' | 'bullets' | 'steps') {
  const ref = parseBlockKey(key)
  if (!ref || ref.kind === 'proofs') return
  const base = blockKey(ref)
  const section = sectionAt(doc(), ref)
  if (!section) return
  if (part === 'intro') {
    commit(c => insertItem(c, `${base}.body`, 0, ''), { caretBefore: currentCaret(), caretAfter: { path: `${base}.body.0`, offset: 0 } })
  } else if (part === 'more') {
    commit(c => addPart(c, `${base}.more`, { href: '', label: '' }), { caretBefore: currentCaret(), caretAfter: { path: `${base}.more.label`, offset: 0 } })
    setUi({ linkBar: `${base}.more` })
  } else if (part === 'image') {
    commit(c => addPart(c, `${base}.image`, emptyShot()), { caretBefore: currentCaret(), announce: 'Picture slot added. Upload a picture or choose one from the library.' })
    setActiveShot(`${base}.image`)
  } else {
    const list = `${base}.${part}`
    const length = (getAt(doc(), list) as unknown[] | undefined)?.length ?? 0
    commit(c => insertItem(c, list, length, newRow(part)), { caretBefore: currentCaret(), caretAfter: { path: firstFieldOfRow(list, length), offset: 0 } })
  }
}

export function removeSectionPart(key: string, part: 'more' | 'image') {
  const ref = parseBlockKey(key)
  if (!ref || ref.kind === 'proofs') return
  commit(c => removePart(c, `${blockKey(ref)}.${part}`), { caretBefore: currentCaret(), announce: part === 'more' ? 'Link removed.' : 'Picture removed.' })
}

// ---------------------------------------------------------------- rows

export function moveRowTo(listPath: FieldPath, from: number, to: number, how: 'drag' | 'key' | 'menu') {
  const content = doc()
  const next = moveItem(content, listPath, from, to)
  if (next === content) return
  const caret = currentCaret()
  const oldPath = `${listPath}.${from}`
  const newPath = `${listPath}.${to}`
  const followed = caret ? remap(caret.path, oldPath, newPath) : null
  const length = (getAt(next, listPath) as unknown[]).length
  commit(() => next, {
    caretBefore: caret,
    caretAfter: followed ? { path: followed, offset: caret?.offset ?? 0 } : null,
    announce: `${describePath(next, newPath)} moved to place ${to + 1} of ${length}.`,
  })
  if (!followed && how !== 'drag') setUi({ focusItem: newPath, hoverItem: null, focusHandle: { kind: 'item', key: newPath } })
  if (how === 'drag') setUi({ focusItem: newPath, hoverItem: null })
}

export function moveRowBy(path: FieldPath, delta: -1 | 1, how: 'key' | 'menu') {
  const item = splitItemPath(path)
  if (!item) return
  const list = getAt(doc(), item.list)
  if (!Array.isArray(list)) return
  const to = item.index + delta
  if (to < 0 || to >= list.length) {
    announce(delta < 0 ? 'Already first.' : 'Already last.')
    return
  }
  moveRowTo(item.list, item.index, to, how)
}

export function addRow(listPath: FieldPath, at: number, value?: unknown) {
  const kind = listKindOf(listPath)
  if (!kind) return
  commit(c => insertItem(c, listPath, at, value ?? newRow(kind)), {
    caretBefore: currentCaret(),
    caretAfter: { path: firstFieldOfRow(listPath, at), offset: 0 },
    announce: `${ROW_NAMES[kind]} added.`,
  })
  if (kind === 'related') setUi({ linkBar: `related.${at}` })
}

export function deleteRow(path: FieldPath) {
  const item = splitItemPath(path)
  if (!item) return
  const kind = listKindOf(item.list)
  const content = doc()
  const name = describePath(content, path)
  const next = removeItem(content, item.list, item.index)
  if (next === content) return
  // Focus moves to the row above, or the one that took this row's place.
  const remaining = getAt(next, item.list)
  const target = Array.isArray(remaining) && remaining.length > 0 ? Math.min(item.index > 0 ? item.index - 1 : 0, remaining.length - 1) : null
  const caretAfter = target !== null && kind !== 'proofs' ? { path: firstFieldOfRow(item.list, target), offset: target < item.index ? 10_000 : 0 } : null
  // Deleted from its menu there is no caret, so undo puts one in the row that comes back.
  commit(() => next, { caretBefore: currentCaret() ?? { path: firstFieldOfRow(item.list, item.index), offset: 0 }, caretAfter, announce: `${name} deleted. Undo brings it back.` })
  setUi({ menu: null, hoverItem: null, focusItem: null })
}

const ROW_NAMES: Record<ListKind, string> = { body: 'Paragraph', bullets: 'Bullet', steps: 'Step', faq: 'Question', proofs: 'Client story', related: 'Related link' }

export function rowName(path: FieldPath): string {
  const item = splitItemPath(path)
  const kind = item ? listKindOf(item.list) : null
  return kind ? ROW_NAMES[kind] : 'Row'
}

export function addProof(proof: Proof | null) {
  const at = doc().proofs.length
  addRow('proofs', at, proof ? structuredClone(proof) : undefined)
}

export function addProofPart(index: number, part: 'quote' | 'link' | 'shot') {
  const base = `proofs.${index}`
  if (part === 'quote') commit(c => addPart(c, `${base}.quote`, ['', '']), { caretBefore: currentCaret(), caretAfter: { path: `${base}.quote.0`, offset: 0 } })
  if (part === 'link') {
    commit(c => addPart(c, `${base}.link`, { url: '', site: '' }), { caretBefore: currentCaret(), caretAfter: { path: `${base}.link.site`, offset: 0 } })
    setUi({ linkBar: `${base}.link` })
  }
  if (part === 'shot') {
    commit(c => addPart(c, `${base}.shot`, emptyShot()), { caretBefore: currentCaret(), announce: 'Screenshot slot added. Upload a picture or choose one from the library.' })
    setActiveShot(`${base}.shot`)
  }
}

export function removeProofPart(index: number, part: 'quote' | 'link' | 'shot') {
  const names = { quote: 'Quote', link: 'Site link', shot: 'Screenshot' }
  commit(c => removePart(c, `proofs.${index}.${part}`), { caretBefore: currentCaret(), announce: `${names[part]} removed.` })
}

// ---------------------------------------------------------------- keyboard moves

/** Alt and an arrow: moves the row around the focus, or with Shift (or outside any row) the whole block. */
export function moveFocused(delta: -1 | 1, wholeBlock: boolean): boolean {
  const el = document.activeElement
  if (!(el instanceof HTMLElement)) return false
  const handleBlock = el.closest<HTMLElement>('[data-pe-handle-block]')?.dataset.peHandleBlock
  if (handleBlock) {
    moveBlockBy(handleBlock, delta, 'key')
    return true
  }
  const handleItem = el.closest<HTMLElement>('[data-pe-handle-item]')?.dataset.peHandleItem
  const itemEl = handleItem ? document.querySelector<HTMLElement>(`[data-pe-item="${CSS.escape(handleItem)}"]`) : el.closest<HTMLElement>('[data-pe-item]')
  const item = handleItem ?? itemEl?.dataset.peItem
  if (item && !wholeBlock) {
    moveRowBy(item, delta, 'key')
    return true
  }
  const block = (itemEl ?? el).closest<HTMLElement>('[data-pe-block]')?.dataset.peBlock
  if (block) {
    moveBlockBy(block, delta, 'key')
    return true
  }
  return false
}

/** Cmd or Ctrl and Enter: a new row below the one holding focus. */
export function addRowBelowFocused(): boolean {
  const el = document.activeElement
  if (!(el instanceof HTMLElement)) return false
  const path = el.closest<HTMLElement>('[data-pe-handle-item]')?.dataset.peHandleItem ?? el.closest<HTMLElement>('[data-pe-item]')?.dataset.peItem
  const item = path ? splitItemPath(path) : null
  if (!item) return false
  addRow(item.list, item.index + 1)
  return true
}
