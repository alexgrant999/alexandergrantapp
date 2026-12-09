import type { BlockRef, FieldPath, InlineNode, LandingContent, Proof, Section, Shot } from '@/components/landing/types'

/*
 * Every change the editor makes to a page goes through this module. Each operation takes a
 * LandingContent and returns a new one, sharing whatever did not change, so undo can keep
 * whole snapshots cheaply and `a !== b` means "something changed".
 */

// ---------------------------------------------------------------- paths

function keysOf(path: FieldPath): string[] {
  return path === '' ? [] : path.split('.')
}

function isIndex(key: string): boolean {
  return /^\d+$/.test(key)
}

export function getAt(content: LandingContent, path: FieldPath): unknown {
  let node: unknown = content
  for (const key of keysOf(path)) {
    if (node === null || typeof node !== 'object') return undefined
    node = (node as Record<string, unknown>)[key]
  }
  return node
}

function setIn(node: unknown, keys: string[], value: unknown, path: string): unknown {
  if (keys.length === 0) return value
  const [key, ...rest] = keys
  if (Array.isArray(node)) {
    const i = Number(key)
    if (!isIndex(key) || i >= node.length) throw new Error(`No row at ${path}`)
    const next = setIn(node[i], rest, value, path)
    if (next === node[i]) return node
    const copy = node.slice()
    copy[i] = next
    return copy
  }
  if (node !== null && typeof node === 'object') {
    const record = node as Record<string, unknown>
    if (rest.length > 0 && (record[key] === null || typeof record[key] !== 'object')) throw new Error(`Nothing at ${path}`)
    const next = setIn(record[key], rest, value, path)
    if (next === record[key] && (next !== undefined || !(key in record))) return node
    const copy = { ...record }
    if (next === undefined) delete copy[key]
    else copy[key] = next
    return copy
  }
  throw new Error(`Nothing at ${path}`)
}

/** Sets the value at a path. Setting `undefined` on an object key removes the key. */
export function setAt(content: LandingContent, path: FieldPath, value: unknown): LandingContent {
  return setIn(content, keysOf(path), value, path) as LandingContent
}

export function setField(content: LandingContent, path: FieldPath, value: string): LandingContent {
  if (typeof getAt(content, path) !== 'string') throw new Error(`${path} is not a text field`)
  if (getAt(content, path) === value) return content
  return setAt(content, path, value)
}

/** Removes an optional part, such as 'before.0.more', 'proofs.1.quote' or 'after.2.image'. */
export function removePart(content: LandingContent, path: FieldPath): LandingContent {
  if (getAt(content, path) === undefined) return content
  return setAt(content, path, undefined)
}

/** Adds an optional part only where it is missing. */
export function addPart(content: LandingContent, path: FieldPath, value: unknown): LandingContent {
  if (getAt(content, path) !== undefined) return content
  return setAt(content, path, value)
}

// ---------------------------------------------------------------- the body run

/**
 * The page body is one ordered run for the user: the `before` sections, the proofs block, then the
 * `after` sections. Run indexes count across all three; the proofs block sits at `before.length`.
 */
export function bodyRun(content: LandingContent): BlockRef[] {
  return [
    ...content.before.map((_, index): BlockRef => ({ kind: 'section', list: 'before', index })),
    { kind: 'proofs' },
    ...content.after.map((_, index): BlockRef => ({ kind: 'section', list: 'after', index })),
  ]
}

export function runIndexOf(content: LandingContent, ref: BlockRef): number {
  if (ref.kind === 'proofs') return content.before.length
  return ref.list === 'before' ? ref.index : content.before.length + 1 + ref.index
}

export function refAtRun(content: LandingContent, runIndex: number): BlockRef | null {
  return bodyRun(content)[runIndex] ?? null
}

export function blockKey(ref: BlockRef): string {
  return ref.kind === 'proofs' ? 'proofs' : `${ref.list}.${ref.index}`
}

export function parseBlockKey(key: string): BlockRef | null {
  if (key === 'proofs') return { kind: 'proofs' }
  const match = /^(before|after)\.(\d+)$/.exec(key)
  if (!match) return null
  return { kind: 'section', list: match[1] as 'before' | 'after', index: Number(match[2]) }
}

type RunSlot = { section: Section } | 'proofs'

function toRun(content: LandingContent): RunSlot[] {
  return [...content.before.map(section => ({ section })), 'proofs' as const, ...content.after.map(section => ({ section }))]
}

function fromRun(content: LandingContent, run: RunSlot[]): LandingContent {
  const at = run.indexOf('proofs')
  const pick = (slots: RunSlot[]) => slots.map(slot => (slot === 'proofs' ? null : slot.section)).filter((s): s is Section => s !== null)
  return { ...content, before: pick(run.slice(0, at)), after: pick(run.slice(at + 1)) }
}

/** Moves the block at run index `from` so that it ends at run index `to`. */
export function moveBlock(content: LandingContent, from: number, to: number): LandingContent {
  const run = toRun(content)
  if (from === to || from < 0 || to < 0 || from >= run.length || to >= run.length) return content
  const [moved] = run.splice(from, 1)
  run.splice(to, 0, moved)
  return fromRun(content, run)
}

/** A drop gap is a position between blocks, 0 to run length. Returns the final index for `moveBlock`. */
export function gapToIndex(from: number, gap: number): number {
  return gap > from ? gap - 1 : gap
}

export function moveBlockBy(content: LandingContent, ref: BlockRef, delta: -1 | 1): LandingContent {
  const from = runIndexOf(content, ref)
  return moveBlock(content, from, from + delta)
}

/** Where a block lands after a move, so focus and selection can follow it. */
export function refAfterMove(content: LandingContent, from: number, to: number): BlockRef | null {
  return refAtRun(moveBlock(content, from, to), from === to ? from : to)
}

/** Inserts a section at a run gap (0 to run length). */
export function insertSection(content: LandingContent, gap: number, section: Section): LandingContent {
  const run = toRun(content)
  const at = Math.max(0, Math.min(gap, run.length))
  run.splice(at, 0, { section })
  return fromRun(content, run)
}

export function removeSection(content: LandingContent, ref: BlockRef): LandingContent {
  if (ref.kind === 'proofs') return content
  const list = content[ref.list]
  if (ref.index < 0 || ref.index >= list.length) return content
  return { ...content, [ref.list]: list.filter((_, i) => i !== ref.index) }
}

export function duplicateSection(content: LandingContent, ref: BlockRef): LandingContent {
  if (ref.kind === 'proofs') return content
  const section = content[ref.list][ref.index]
  if (!section) return content
  return insertSection(content, runIndexOf(content, ref) + 1, structuredClone(section))
}

export function sectionAt(content: LandingContent, ref: BlockRef): Section | null {
  if (ref.kind === 'proofs') return null
  return content[ref.list][ref.index] ?? null
}

// ---------------------------------------------------------------- section types

export type SectionKind = 'text' | 'bullets' | 'steps' | 'faq'

export const SECTION_KINDS: { kind: SectionKind; label: string }[] = [
  { kind: 'text', label: 'Text' },
  { kind: 'bullets', label: 'Bullet list' },
  { kind: 'steps', label: 'Numbered steps' },
  { kind: 'faq', label: 'Questions and answers' },
]

export function sectionKind(section: Section): SectionKind {
  if (section.faq) return 'faq'
  if (section.steps) return 'steps'
  if (section.bullets) return 'bullets'
  return 'text'
}

export function newSection(kind: SectionKind): Section {
  switch (kind) {
    case 'text': return { heading: '', body: [''] }
    case 'bullets': return { heading: '', bullets: [''] }
    case 'steps': return { heading: '', steps: [['', '']] }
    case 'faq': return { heading: '', faq: [['', '']] }
  }
}

// ---------------------------------------------------------------- inline nodes

export function nodesLength(nodes: InlineNode[]): number {
  return nodes.reduce((sum, node) => sum + (node.type === 'text' ? node.text.length : nodesLength(node.children)), 0)
}

export function nodesText(nodes: InlineNode[]): string {
  return nodes.map(node => (node.type === 'text' ? node.text : nodesText(node.children))).join('')
}

function sameMark(a: InlineNode, b: InlineNode): boolean {
  if (a.type === 'text' || b.type === 'text' || a.type !== b.type) return false
  return a.type !== 'link' || (b.type === 'link' && a.href === b.href)
}

/** Merges neighbouring text and identical marks, drops empty nodes and links nested inside links. */
export function normalizeNodes(nodes: InlineNode[], insideLink = false): InlineNode[] {
  const out: InlineNode[] = []
  for (const node of nodes) {
    let next: InlineNode[]
    if (node.type === 'text') next = node.text ? [node] : []
    else if (node.type === 'link' && insideLink) next = normalizeNodes(node.children, true)
    else {
      const children = normalizeNodes(node.children, insideLink || node.type === 'link')
      next = children.length ? [{ ...node, children } as InlineNode] : []
    }
    for (const n of next) {
      const last = out[out.length - 1]
      if (last && last.type === 'text' && n.type === 'text') out[out.length - 1] = { type: 'text', text: last.text + n.text }
      else if (last && sameMark(last, n) && last.type !== 'text' && n.type !== 'text') out[out.length - 1] = { ...last, children: normalizeNodes([...last.children, ...n.children], insideLink || last.type === 'link') } as InlineNode
      else out.push(n)
    }
  }
  return out
}

/** Splits inline nodes at a text offset. Marks that straddle the offset are cut in two. */
export function splitNodes(nodes: InlineNode[], offset: number): [InlineNode[], InlineNode[]] {
  const left: InlineNode[] = []
  const right: InlineNode[] = []
  let pos = 0
  for (const node of nodes) {
    const length = node.type === 'text' ? node.text.length : nodesLength(node.children)
    if (pos + length <= offset) left.push(node)
    else if (pos >= offset) right.push(node)
    else {
      const at = offset - pos
      if (node.type === 'text') {
        left.push({ type: 'text', text: node.text.slice(0, at) })
        right.push({ type: 'text', text: node.text.slice(at) })
      } else {
        const [l, r] = splitNodes(node.children, at)
        left.push({ ...node, children: l } as InlineNode)
        right.push({ ...node, children: r } as InlineNode)
      }
    }
    pos += length
  }
  return [normalizeNodes(left), normalizeNodes(right)]
}

function trimEdge(nodes: InlineNode[], side: 'start' | 'end'): InlineNode[] {
  const list = nodes.slice()
  const i = side === 'start' ? 0 : list.length - 1
  const node = list[i]
  if (!node) return list
  if (node.type === 'text') {
    const text = side === 'start' ? node.text.trimStart() : node.text.trimEnd()
    if (text) list[i] = { type: 'text', text }
    else {
      list.splice(i, 1)
      return trimEdge(list, side)
    }
    return list
  }
  const children = trimEdge(node.children, side)
  if (children.length === 0) {
    list.splice(i, 1)
    return trimEdge(list, side)
  }
  list[i] = { ...node, children } as InlineNode
  return list
}

export function trimNodes(nodes: InlineNode[]): InlineNode[] {
  return trimEdge(trimEdge(nodes, 'start'), 'end')
}

// ---------------------------------------------------------------- rows

export type ListKind = 'body' | 'bullets' | 'steps' | 'faq' | 'proofs' | 'related'

const SECTION_LISTS: ListKind[] = ['body', 'bullets', 'steps', 'faq']

export function listKindOf(listPath: FieldPath): ListKind | null {
  const last = keysOf(listPath).pop() ?? ''
  return (['body', 'bullets', 'steps', 'faq', 'proofs', 'related'] as const).find(k => k === last) ?? null
}

/** 'before.0.bullets.2' becomes { list: 'before.0.bullets', index: 2 }. */
export function splitItemPath(path: FieldPath): { list: FieldPath; index: number } | null {
  const match = /^(.*)\.(\d+)$/.exec(path)
  if (!match) return null
  return { list: match[1], index: Number(match[2]) }
}

export function newRow(kind: ListKind): string | [string, string] | Proof | { href: string; label: string } {
  switch (kind) {
    case 'body':
    case 'bullets': return ''
    case 'steps':
    case 'faq': return ['', '']
    case 'proofs': return blankProof()
    case 'related': return { href: '', label: '' }
  }
}

export function blankProof(): Proof {
  return { name: '', summary: '', sign: ['', ''] }
}

function listAt(content: LandingContent, listPath: FieldPath): unknown[] {
  const list = getAt(content, listPath)
  if (!Array.isArray(list)) throw new Error(`No list at ${listPath}`)
  return list
}

/** Section lists that end up empty are removed, so the page never draws an empty list. */
function writeList(content: LandingContent, listPath: FieldPath, list: unknown[]): LandingContent {
  const kind = listKindOf(listPath)
  if (list.length === 0 && kind && SECTION_LISTS.includes(kind)) return setAt(content, listPath, undefined)
  return setAt(content, listPath, list)
}

export function moveItem(content: LandingContent, listPath: FieldPath, from: number, to: number): LandingContent {
  const list = listAt(content, listPath).slice()
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return content
  const [moved] = list.splice(from, 1)
  list.splice(to, 0, moved)
  return writeList(content, listPath, list)
}

/** Inserts a row. A missing section list (no bullets yet) is created. */
export function insertItem(content: LandingContent, listPath: FieldPath, at: number, value: unknown): LandingContent {
  const existing = getAt(content, listPath)
  const list = Array.isArray(existing) ? existing.slice() : []
  list.splice(Math.max(0, Math.min(at, list.length)), 0, value)
  return setAt(content, listPath, list)
}

export function removeItem(content: LandingContent, listPath: FieldPath, index: number): LandingContent {
  const list = listAt(content, listPath)
  if (index < 0 || index >= list.length) return content
  return writeList(content, listPath, list.filter((_, i) => i !== index))
}

// ---------------------------------------------------------------- split, join and paste in paragraphs and bullets

export type InlineCodec = { parse: (text: string) => InlineNode[]; serialize: (nodes: InlineNode[]) => string }

export type Caret = { path: FieldPath; offset: number }

/** Paragraphs and bullets split on Enter and join on Backspace. Other rows do not. */
export function isFlowRow(path: FieldPath): boolean {
  return /^(before|after)\.\d+\.(body|bullets)\.\d+$/.test(path)
}

/**
 * Splits a paragraph or bullet at a text offset into two rows, keeping every character, so joining
 * them again gives back the text exactly. Spaces at the cut stay at the end of the first row, where
 * they draw nothing, and the new row starts at its first word. A cut inside a word adds no space.
 * The caret goes to the start of the new row.
 */
export function splitRow(content: LandingContent, path: FieldPath, offset: number, codec: InlineCodec): { content: LandingContent; caret: Caret } {
  const item = splitItemPath(path)
  const value = getAt(content, path)
  if (!item || typeof value !== 'string') throw new Error(`${path} is not a row`)
  const nodes = codec.parse(value)
  const text = nodesText(nodes)
  let cut = Math.max(0, Math.min(offset, text.length))
  while (cut < text.length && /\s/.test(text[cut])) cut++
  const [left, right] = splitNodes(nodes, cut)
  let next = setAt(content, path, codec.serialize(left))
  next = insertItem(next, item.list, item.index + 1, codec.serialize(right))
  return { content: next, caret: { path: `${item.list}.${item.index + 1}`, offset: 0 } }
}

/** Joins a row onto the one before it, exactly, adding nothing between. Returns null for the first row. The caret lands where the two met. */
export function joinWithPrevious(content: LandingContent, path: FieldPath, codec: InlineCodec): { content: LandingContent; caret: Caret } | null {
  const item = splitItemPath(path)
  if (!item || item.index === 0) return null
  const prevPath = `${item.list}.${item.index - 1}`
  const prev = getAt(content, prevPath)
  const current = getAt(content, path)
  if (typeof prev !== 'string' || typeof current !== 'string') return null
  const prevNodes = codec.parse(prev)
  const joined = normalizeNodes([...prevNodes, ...codec.parse(current)])
  let next = setAt(content, prevPath, codec.serialize(joined))
  next = removeItem(next, item.list, item.index)
  return { content: next, caret: { path: prevPath, offset: nodesLength(prevNodes) } }
}

/** Delete at the end of a row pulls the next row up into it. */
export function joinWithNext(content: LandingContent, path: FieldPath, codec: InlineCodec): { content: LandingContent; caret: Caret } | null {
  const item = splitItemPath(path)
  if (!item) return null
  const list = getAt(content, item.list)
  if (!Array.isArray(list) || item.index + 1 >= list.length) return null
  return joinWithPrevious(content, `${item.list}.${item.index + 1}`, codec)
}

/**
 * Pastes several lines into a paragraph or bullet at a text offset: the first line joins the text
 * before the caret, each further line becomes its own row, and the text after the caret follows the last line.
 */
export function pasteLines(content: LandingContent, path: FieldPath, offset: number, lines: string[], codec: InlineCodec): { content: LandingContent; caret: Caret } {
  const item = splitItemPath(path)
  const value = getAt(content, path)
  if (!item || typeof value !== 'string') throw new Error(`${path} is not a row`)
  const filled = lines.map(line => line.replace(/\s+/g, ' ')).filter(line => line.trim())
  const [left, right] = splitNodes(codec.parse(value), offset)
  // One line goes in as typed, spaces and all. With several, each line's edges are trimmed where it
  // starts or ends a row, and kept where it meets the text either side of the caret.
  const clean = filled.length > 1
    ? filled.map((line, i) => {
        let out = line
        if (i > 0 || left.length === 0) out = out.trimStart()
        if (i < filled.length - 1 || right.length === 0) out = out.trimEnd()
        return out
      })
    : filled
  const text = (t: string): InlineNode[] => (t ? [{ type: 'text', text: t }] : [])
  if (clean.length <= 1) {
    const middle = text(clean[0] ?? '')
    const nodes = normalizeNodes([...left, ...middle, ...right])
    return { content: setAt(content, path, codec.serialize(nodes)), caret: { path, offset: nodesLength(left) + nodesLength(middle) } }
  }
  const rows: InlineNode[][] = clean.map(line => text(line))
  const last = rows.length - 1
  const caretOffset = nodesLength(rows[last])
  rows[0] = normalizeNodes([...left, ...rows[0]])
  rows[last] = normalizeNodes([...rows[last], ...right])
  let next = setAt(content, path, codec.serialize(rows[0]))
  for (let i = 1; i < rows.length; i++) next = insertItem(next, item.list, item.index + i, codec.serialize(rows[i]))
  return { content: next, caret: { path: `${item.list}.${item.index + last}`, offset: caretOffset } }
}

// ---------------------------------------------------------------- changing a section's type

type Row = { head: string; text: string }

function rowsOf(section: Section, kind: SectionKind): Row[] {
  switch (kind) {
    case 'text': return (section.body ?? []).map(text => ({ head: '', text }))
    case 'bullets': return (section.bullets ?? []).map(text => ({ head: '', text }))
    case 'steps': return (section.steps ?? []).map(([head, text]) => ({ head, text }))
    case 'faq': return (section.faq ?? []).map(([head, text]) => ({ head, text }))
  }
}

/** A row with a plain heading becomes one rich line: the heading in bold, then the text. */
function flatten(row: Row, codec: InlineCodec): string {
  if (!row.head) return row.text
  const head: InlineNode = { type: 'bold', children: [{ type: 'text', text: row.head }] }
  const text = codec.parse(row.text)
  return codec.serialize(normalizeNodes(text.length ? [head, { type: 'text', text: ' ' }, ...text] : [head]))
}

/**
 * Changes a section between text, bullets, steps and questions. Nothing typed is lost: rows carry
 * across, and a heading that has nowhere to go is kept in bold at the start of its line.
 * Question sections show no paragraphs, so paragraphs become questions' answers there.
 */
export function convertSection(section: Section, to: SectionKind, codec: InlineCodec): Section {
  const from = sectionKind(section)
  if (from === to) return section
  const rows = rowsOf(section, from)
  const rest: Section = { ...section }
  delete rest[from === 'text' ? 'body' : from]
  const ensure = (list: Row[]) => (list.length ? list : [{ head: '', text: '' }])
  switch (to) {
    case 'text':
      return { ...rest, body: [...(rest.body ?? []), ...rows.map(row => flatten(row, codec))] }
    case 'bullets':
      return { ...rest, bullets: [...(rest.bullets ?? []), ...ensure(rows).map(row => flatten(row, codec))] }
    case 'steps':
      return { ...rest, steps: [...(rest.steps ?? []), ...ensure(rows).map((row): [string, string] => [row.head, row.text])] }
    case 'faq': {
      const intro = (rest.body ?? []).map(text => ({ head: '', text }))
      delete rest.body
      return { ...rest, faq: [...(rest.faq ?? []), ...ensure([...intro, ...rows]).map((row): [string, string] => [row.head, row.text])] }
    }
  }
}

export function changeSectionKind(content: LandingContent, ref: BlockRef, to: SectionKind, codec: InlineCodec): LandingContent {
  if (ref.kind === 'proofs') return content
  const section = content[ref.list][ref.index]
  if (!section) return content
  const next = convertSection(section, to, codec)
  if (next === section) return content
  return setAt(content, `${ref.list}.${ref.index}`, next)
}

// ---------------------------------------------------------------- pictures

export function emptyShot(): Shot {
  return { image: '', alt: '' }
}

// ---------------------------------------------------------------- comparing

/**
 * True when two pages hold the same content. Key order is ignored, because content read back from
 * the database comes in the database's own key order. A key set to undefined counts as absent.
 */
export function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((item, i) => sameContent(item, b[i]))
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  for (const key of keys) if (!sameContent(left[key], right[key])) return false
  return true
}

