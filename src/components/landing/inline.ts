import type { InlineNode } from './types'

/**
 * Inline marks in rich fields, stored as text: **bold**, *italic* and [label](href).
 *
 * Every tree has one canonical form: links outermost, then bold, then italic; italic holds only text,
 * no mark is empty, nothing nests inside its own kind, and neighbours with the same marks are merged.
 * Trees that look the same on the page (bold inside italic, italic inside bold) share that form, because
 * `***x***` can only be spelled one way. `parseInline` always returns the canonical form, and
 * `parseInline(serializeInline(n))` deep-equals `normalizeInline(n)` for any tree.
 */

const ESCAPABLE = new Set(['*', '[', ']', '(', ')', '\\'])

/** Links may only point at this site (`/path`, `#anchor`) or at http, https, mailto and tel. */
export function isSafeHref(href: string): boolean {
  // Backslashes are refused too: browsers read `/\host` as `//host`.
  if (/[\s\u0000-\u001f\u007f-\u009f\\]/.test(href)) return false
  if (href.startsWith('/')) {
    // An empty or dot segment can resolve to `//host`, which reads as another site. URLs treat %2e as a dot.
    const path = href.split(/[?#]/)[0]
    return !path.includes('//') && !path.split('/').some(segment => /^(\.|%2e){1,2}$/i.test(segment))
  }
  if (href.startsWith('#')) return true
  return /^(https?:\/\/|mailto:|tel:)./i.test(href)
}

type Mark = 'bold' | 'italic' | 'link'
type Run = { nodes: InlineNode[]; end: number; closed: boolean }

export function parseInline(text: string): InlineNode[] {
  // A failed opener falls back to literal text and the parse goes on from the next character, so the
  // same stretch can be tried again under the same marks. Remembering each try keeps that polynomial.
  const memo = new Map<string, Run>()

  function run(start: number, stack: Mark[]): Run {
    const key = `${start}:${stack.join()}`
    const seen = memo.get(key)
    if (seen) return seen

    const inner = stack[stack.length - 1]
    const inLink = stack.includes('link')
    const nodes: InlineNode[] = []
    let buf = ''
    const done = (end: number, closed: boolean): Run => {
      if (buf) nodes.push({ type: 'text', text: buf })
      const result = { nodes, end, closed }
      memo.set(key, result)
      return result
    }
    const push = (node: InlineNode) => {
      if (buf) nodes.push({ type: 'text', text: buf })
      buf = ''
      nodes.push(node)
    }

    let i = start
    while (i < text.length) {
      const c = text[i]
      if (c === '\\' && ESCAPABLE.has(text[i + 1])) {
        buf += text[i + 1]
        i += 2
        continue
      }
      if (c === '*') {
        if (inner === 'italic') return done(i, true)
        if (inner === 'bold' && text[i + 1] === '*') return done(i, true)
        const kind = text[i + 1] === '*' ? 'bold' : 'italic'
        const width = kind === 'bold' ? 2 : 1
        const body = run(i + width, [...stack, kind])
        if (body.closed && body.nodes.length > 0) {
          push({ type: kind, children: body.nodes })
          i = body.end + width
        } else {
          buf += '*'
          i += 1
        }
        continue
      }
      // A label ends at its first bare `]`, and a bold or italic still open inside it fails there.
      // A bare `[` inside a label fails the outer link, so the `[` nearest the `](` makes the link.
      if (c === ']' && inLink) return done(i, inner === 'link')
      if (c === '[' && inLink) return done(i, false)
      if (c === '[') {
        const link = readLink(i, stack)
        if (link) {
          push(link.node)
          i = link.end
        } else {
          buf += '['
          i += 1
        }
        continue
      }
      buf += c
      i += 1
    }
    return done(i, false)
  }

  function readLink(open: number, stack: Mark[]): { node: InlineNode; end: number } | null {
    const label = run(open + 1, [...stack, 'link'])
    if (!label.closed || label.nodes.length === 0 || text[label.end + 1] !== '(') return null
    let href = ''
    let j = label.end + 2
    while (j < text.length && text[j] !== ')') {
      if (text[j] === '\\' && ESCAPABLE.has(text[j + 1])) {
        href += text[j + 1]
        j += 2
      } else {
        href += text[j]
        j += 1
      }
    }
    if (j >= text.length || !isSafeHref(href)) return null
    return { node: { type: 'link', href, children: label.nodes }, end: j + 1 }
  }

  return normalizeInline(run(0, []).nodes)
}

type Segment = { text: string; bold: boolean; italic: boolean; href: string | null }

function flatten(nodes: InlineNode[], marks: Omit<Segment, 'text'>, out: Segment[]): Segment[] {
  for (const node of nodes) {
    if (node.type === 'text') {
      if (node.text) out.push({ text: node.text, ...marks })
    } else if (node.type === 'link') {
      // A link inside a link keeps the outer target. A link with an unsafe target keeps its words and loses the link.
      flatten(node.children, { ...marks, href: marks.href ?? (isSafeHref(node.href) ? node.href : null) }, out)
    } else {
      flatten(node.children, { ...marks, [node.type]: true }, out)
    }
  }
  return out
}

function runsOf<K>(segments: Segment[], keyOf: (s: Segment) => K): { key: K; segments: Segment[] }[] {
  const runs: { key: K; segments: Segment[] }[] = []
  for (const s of segments) {
    const last = runs[runs.length - 1]
    if (last && last.key === keyOf(s)) last.segments.push(s)
    else runs.push({ key: keyOf(s), segments: [s] })
  }
  return runs
}

function buildItalic(segments: Segment[]): InlineNode[] {
  return runsOf(segments, s => s.italic).map(r => {
    const text: InlineNode = { type: 'text', text: r.segments.map(s => s.text).join('') }
    return r.key ? { type: 'italic', children: [text] } : text
  })
}

function buildBold(segments: Segment[]): InlineNode[] {
  return runsOf(segments, s => s.bold).flatMap(r => (r.key ? [{ type: 'bold' as const, children: buildItalic(r.segments) }] : buildItalic(r.segments)))
}

/** The canonical form of a tree. Two trees that draw the same words with the same marks normalise to the same tree. */
export function normalizeInline(nodes: InlineNode[]): InlineNode[] {
  const segments = flatten(nodes, { bold: false, italic: false, href: null }, [])
  return runsOf(segments, s => s.href).flatMap(r => (r.key === null ? buildBold(r.segments) : [{ type: 'link' as const, href: r.key, children: buildBold(r.segments) }]))
}

// Text escapes only what could be read as a mark: every `*`, `[` and `\`, and `]` inside a link label.
// Parentheses in text stay bare. In a target, `(`, `)` and `\` are escaped.
function write(nodes: InlineNode[], inLink: boolean): string {
  return nodes
    .map(node => {
      if (node.type === 'text') return node.text.replace(inLink ? /[\\*[\]]/g : /[\\*[]/g, '\\$&')
      if (node.type === 'link') return `[${write(node.children, true)}](${node.href.replace(/[\\()]/g, '\\$&')})`
      const stars = node.type === 'bold' ? '**' : '*'
      return `${stars}${write(node.children, inLink)}${stars}`
    })
    .join('')
}

export function serializeInline(nodes: InlineNode[]): string {
  return write(normalizeInline(nodes), false)
}

function plain(nodes: InlineNode[]): string {
  return nodes.map(node => (node.type === 'text' ? node.text : plain(node.children))).join('')
}

/** The words a reader sees, marks removed and escapes undone. For metadata and structured data. */
export function stripInline(text: string): string {
  return plain(parseInline(text))
}
