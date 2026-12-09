import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { InlineNode, LandingContent, Section } from '@/components/landing/types'
import {
  addPart, blockKey, bodyRun, changeSectionKind, convertSection, duplicateSection, gapToIndex, getAt, insertItem, insertSection,
  isFlowRow, joinWithNext, joinWithPrevious, moveBlock, moveBlockBy, moveItem, newSection, normalizeNodes, nodesLength,
  parseBlockKey, pasteLines, refAfterMove, refAtRun, removeItem, removePart, removeSection, runIndexOf, sectionKind,
  setAt, setField, splitItemPath, splitNodes, splitRow, trimNodes, type InlineCodec, type SectionKind,
} from '@/components/page-editor/ops'
import { describePath } from '@/components/page-editor/labels'
import { parseInline, serializeInline, stripInline } from '@/components/landing/inline'

// A small stand-in for the shared inline codec: **bold**, *italic*, [label](href), no escapes.
function parse(s: string): InlineNode[] {
  const out: InlineNode[] = []
  let buf = ''
  let i = 0
  const flush = () => {
    if (buf) out.push({ type: 'text', text: buf })
    buf = ''
  }
  while (i < s.length) {
    if (s.startsWith('**', i)) {
      const end = s.indexOf('**', i + 2)
      if (end > i) {
        flush()
        out.push({ type: 'bold', children: parse(s.slice(i + 2, end)) })
        i = end + 2
        continue
      }
    }
    if (s[i] === '*') {
      const end = s.indexOf('*', i + 1)
      if (end > i) {
        flush()
        out.push({ type: 'italic', children: parse(s.slice(i + 1, end)) })
        i = end + 1
        continue
      }
    }
    if (s[i] === '[') {
      const m = /^\[([^\]]*)\]\(([^)]*)\)/.exec(s.slice(i))
      if (m) {
        flush()
        out.push({ type: 'link', href: m[2], children: parse(m[1]) })
        i += m[0].length
        continue
      }
    }
    buf += s[i]
    i++
  }
  flush()
  return out
}
function serialize(nodes: InlineNode[]): string {
  return nodes
    .map(n => {
      if (n.type === 'text') return n.text
      if (n.type === 'link') return `[${serialize(n.children)}](${n.href})`
      return n.type === 'bold' ? `**${serialize(n.children)}**` : `*${serialize(n.children)}*`
    })
    .join('')
}
const codec: InlineCodec = { parse, serialize }

const sec = (heading: string, extra: Partial<Section> = {}): Section => ({ heading, body: [`${heading} body`], ...extra })

function page(before: string[], after: string[]): LandingContent {
  return {
    path: '/test-page',
    crumb: 'Test page',
    title: 'Test',
    description: 'A test page',
    h1: 'Headline',
    lead: 'The lead',
    before: before.map(h => sec(h)),
    proofHeading: 'Proofs',
    proofs: [{ name: 'Client', summary: 'It went well.', sign: ['+10%', 'Sales'] }],
    after: after.map(h => sec(h)),
    related: [{ href: '/a', label: 'A' }, { href: '/b', label: 'B' }],
  }
}

/** The body run as labels, with P for the proofs block. */
function runLabels(c: LandingContent): string[] {
  return [...c.before.map(s => s.heading), 'P', ...c.after.map(s => s.heading)]
}

describe('paths', () => {
  test('getAt reads nested values and tuple halves', () => {
    const c = page(['A'], ['C'])
    assert.equal(getAt(c, 'before.0.heading'), 'A')
    assert.equal(getAt(c, 'proofs.0.sign.1'), 'Sales')
    assert.equal(getAt(c, 'before.0.bullets.0'), undefined)
    assert.equal(getAt(c, 'nothing.here'), undefined)
  })

  test('setField copies only the changed branch', () => {
    const c = page(['A', 'B'], ['C'])
    const next = setField(c, 'before.1.heading', 'B2')
    assert.notEqual(next, c)
    assert.equal(next.before[1].heading, 'B2')
    assert.equal(c.before[1].heading, 'B', 'the original is untouched')
    assert.equal(next.before[0], c.before[0], 'siblings are shared')
    assert.equal(next.after, c.after)
    assert.equal(next.proofs, c.proofs)
  })

  test('setField with the same value returns the same object', () => {
    const c = page(['A'], [])
    assert.equal(setField(c, 'h1', 'Headline'), c)
  })

  test('setField refuses paths that are not text', () => {
    const c = page(['A'], [])
    assert.throws(() => setField(c, 'before.0', 'x'))
    assert.throws(() => setField(c, 'before.3.heading', 'x'))
    assert.throws(() => setField(c, 'before.0.more.label', 'x'))
  })

  test('setAt sets tuple halves and throws on a missing branch', () => {
    const c = page(['A'], [])
    const next = setAt(c, 'proofs.0.sign.0', '+20%')
    assert.deepEqual(next.proofs[0].sign, ['+20%', 'Sales'])
    assert.throws(() => setAt(c, 'proofs.0.quote.0', 'x'))
    assert.throws(() => setAt(c, 'before.0.body.5', 'x'), 'no appending by index')
  })

  test('addPart and removePart manage optional parts', () => {
    const c = page(['A'], [])
    const withMore = addPart(c, 'before.0.more', { href: '/x', label: 'More' })
    assert.deepEqual(withMore.before[0].more, { href: '/x', label: 'More' })
    assert.equal(addPart(withMore, 'before.0.more', { href: '/y', label: 'Y' }), withMore, 'an existing part is kept')
    const without = removePart(withMore, 'before.0.more')
    assert.equal('more' in without.before[0], false, 'the key is gone, not set to undefined')
    assert.equal(removePart(without, 'before.0.more'), without)
    const quoted = addPart(c, 'proofs.0.quote', ['Great', 'Owner'])
    assert.deepEqual(removePart(quoted, 'proofs.0.quote').proofs[0], c.proofs[0])
  })
})

describe('the body run', () => {
  test('runs before, proofs, after in order', () => {
    const c = page(['A', 'B'], ['C'])
    assert.deepEqual(bodyRun(c), [
      { kind: 'section', list: 'before', index: 0 },
      { kind: 'section', list: 'before', index: 1 },
      { kind: 'proofs' },
      { kind: 'section', list: 'after', index: 0 },
    ])
    assert.equal(runIndexOf(c, { kind: 'proofs' }), 2)
    assert.equal(runIndexOf(c, { kind: 'section', list: 'after', index: 0 }), 3)
    assert.deepEqual(refAtRun(c, 3), { kind: 'section', list: 'after', index: 0 })
    assert.equal(refAtRun(c, 4), null)
  })

  test('block keys round-trip', () => {
    for (const ref of bodyRun(page(['A'], ['C', 'D']))) assert.deepEqual(parseBlockKey(blockKey(ref)), ref)
    assert.equal(parseBlockKey('middle.0'), null)
    assert.equal(parseBlockKey('before.x'), null)
  })
})

describe('moving a block across before, proofs and after', () => {
  const c = page(['A', 'B'], ['C', 'D'])

  test('named moves land where a person expects', () => {
    assert.deepEqual(runLabels(moveBlock(c, 0, 2)), ['B', 'P', 'A', 'C', 'D'], 'A past the proofs goes to the top of after')
    assert.deepEqual(moveBlock(c, 0, 2).before.map(s => s.heading), ['B'])
    assert.deepEqual(moveBlock(c, 0, 2).after.map(s => s.heading), ['A', 'C', 'D'])
    assert.deepEqual(runLabels(moveBlock(c, 3, 2)), ['A', 'B', 'C', 'P', 'D'], 'C up past the proofs goes to the end of before')
    assert.deepEqual(moveBlock(c, 3, 2).before.map(s => s.heading), ['A', 'B', 'C'])
    assert.deepEqual(runLabels(moveBlock(c, 2, 0)), ['P', 'A', 'B', 'C', 'D'], 'proofs to the top empties before')
    assert.deepEqual(moveBlock(c, 2, 0).before, [])
    assert.deepEqual(runLabels(moveBlock(c, 2, 4)), ['A', 'B', 'C', 'D', 'P'], 'proofs to the end empties after')
    assert.deepEqual(moveBlock(c, 2, 4).after, [])
    assert.deepEqual(runLabels(moveBlock(c, 4, 0)), ['D', 'A', 'B', 'P', 'C'], 'last to first')
    assert.deepEqual(runLabels(moveBlock(c, 0, 4)), ['B', 'P', 'C', 'D', 'A'], 'first to last')
    assert.deepEqual(runLabels(moveBlock(c, 1, 3)), ['A', 'P', 'C', 'B', 'D'])
    assert.deepEqual(runLabels(moveBlock(c, 2, 1)), ['A', 'P', 'B', 'C', 'D'], 'proofs up one swaps with B')
    assert.deepEqual(runLabels(moveBlock(c, 2, 3)), ['A', 'B', 'C', 'P', 'D'], 'proofs down one swaps with C')
  })

  test('every from and to keeps every section, in order, with the moved one at `to`', () => {
    const labels = runLabels(c)
    for (let from = 0; from < labels.length; from++) {
      for (let to = 0; to < labels.length; to++) {
        const result = runLabels(moveBlock(c, from, to))
        const expected = labels.slice()
        const [moved] = expected.splice(from, 1)
        expected.splice(to, 0, moved)
        assert.deepEqual(result, expected, `from ${from} to ${to}`)
        assert.equal(result[to], labels[from])
        const next = moveBlock(c, from, to)
        assert.equal(next.before.length + next.after.length, 4, 'no section lost or doubled')
        assert.equal(next.before.length, result.indexOf('P'))
      }
    }
  })

  test('the moved section keeps its content', () => {
    const rich = { ...c, before: [sec('A', { bullets: ['x', 'y'], more: { href: '/m', label: 'M' } }), c.before[1]] }
    const next = moveBlock(rich, 0, 4)
    assert.equal(next.after[2], rich.before[0], 'same object, nothing rebuilt')
  })

  test('a move to the same place, or out of range, changes nothing', () => {
    for (let i = 0; i < 5; i++) assert.equal(moveBlock(c, i, i), c)
    assert.equal(moveBlock(c, -1, 2), c)
    assert.equal(moveBlock(c, 0, 5), c)
    assert.equal(moveBlock(c, 5, 0), c)
  })

  test('works when before or after is empty', () => {
    const noBefore = page([], ['C', 'D'])
    assert.deepEqual(runLabels(moveBlock(noBefore, 1, 0)), ['C', 'P', 'D'])
    assert.deepEqual(runLabels(moveBlock(noBefore, 0, 2)), ['C', 'D', 'P'])
    const noAfter = page(['A', 'B'], [])
    assert.deepEqual(runLabels(moveBlock(noAfter, 0, 2)), ['B', 'P', 'A'])
    assert.deepEqual(runLabels(moveBlock(noAfter, 2, 0)), ['P', 'A', 'B'])
    const onlyProofs = page([], [])
    assert.equal(moveBlock(onlyProofs, 0, 0), onlyProofs)
  })

  test('drop gaps map to final indexes, and the gaps either side of a block are no-ops', () => {
    // Run A B P C D has gaps 0 to 5. Dragging B (index 1):
    assert.equal(gapToIndex(1, 0), 0)
    assert.equal(gapToIndex(1, 1), 1, 'just above itself')
    assert.equal(gapToIndex(1, 2), 1, 'just below itself')
    assert.equal(gapToIndex(1, 3), 2, 'below the proofs')
    assert.equal(gapToIndex(1, 5), 4)
    for (let from = 0; from < 5; from++) {
      assert.equal(moveBlock(c, from, gapToIndex(from, from)), c)
      assert.equal(moveBlock(c, from, gapToIndex(from, from + 1)), c)
    }
    // Every gap for the proofs block puts it exactly there.
    for (let gap = 0; gap <= 5; gap++) {
      const next = moveBlock(c, 2, gapToIndex(2, gap))
      const before = ['A', 'B', 'C', 'D'].slice(0, gap > 2 ? gap - 1 : gap)
      assert.deepEqual(next.before.map(s => s.heading), before, `proofs into gap ${gap}`)
    }
  })

  test('move up and down by one, stopping at the ends', () => {
    assert.equal(moveBlockBy(c, { kind: 'section', list: 'before', index: 0 }, -1), c)
    assert.equal(moveBlockBy(c, { kind: 'section', list: 'after', index: 1 }, 1), c)
    assert.deepEqual(runLabels(moveBlockBy(c, { kind: 'section', list: 'before', index: 1 }, 1)), ['A', 'P', 'B', 'C', 'D'])
    assert.deepEqual(runLabels(moveBlockBy(c, { kind: 'section', list: 'after', index: 0 }, -1)), ['A', 'B', 'C', 'P', 'D'])
    assert.deepEqual(runLabels(moveBlockBy(c, { kind: 'proofs' }, -1)), ['A', 'P', 'B', 'C', 'D'])
    assert.deepEqual(runLabels(moveBlockBy(c, { kind: 'proofs' }, 1)), ['A', 'B', 'C', 'P', 'D'])
  })

  test('refAfterMove names where the block ended up', () => {
    assert.deepEqual(refAfterMove(c, 1, 3), { kind: 'section', list: 'after', index: 1 }, 'A P C B D')
    assert.deepEqual(refAfterMove(c, 3, 1), { kind: 'section', list: 'before', index: 1 })
    assert.deepEqual(refAfterMove(c, 2, 0), { kind: 'proofs' })
  })
})

describe('adding and removing sections', () => {
  const c = page(['A', 'B'], ['C'])

  test('insert at every gap', () => {
    const at = (gap: number) => runLabels(insertSection(c, gap, sec('N')))
    assert.deepEqual(at(0), ['N', 'A', 'B', 'P', 'C'])
    assert.deepEqual(at(1), ['A', 'N', 'B', 'P', 'C'])
    assert.deepEqual(at(2), ['A', 'B', 'N', 'P', 'C'], 'above the proofs joins before')
    assert.deepEqual(at(3), ['A', 'B', 'P', 'N', 'C'], 'below the proofs joins after')
    assert.deepEqual(at(4), ['A', 'B', 'P', 'C', 'N'])
    assert.deepEqual(at(99), ['A', 'B', 'P', 'C', 'N'], 'clamped')
    assert.equal(insertSection(c, 3, sec('N')).after[0].heading, 'N')
  })

  test('new sections of each kind', () => {
    for (const kind of ['text', 'bullets', 'steps', 'faq'] as SectionKind[]) assert.equal(sectionKind(newSection(kind)), kind)
    assert.notEqual(newSection('bullets').bullets, newSection('bullets').bullets, 'fresh arrays each time')
  })

  test('remove and duplicate', () => {
    assert.deepEqual(runLabels(removeSection(c, { kind: 'section', list: 'before', index: 0 })), ['B', 'P', 'C'])
    assert.deepEqual(runLabels(removeSection(c, { kind: 'section', list: 'after', index: 0 })), ['A', 'B', 'P'])
    assert.equal(removeSection(c, { kind: 'proofs' }), c, 'the proofs block stays')
    const dup = duplicateSection(c, { kind: 'section', list: 'before', index: 1 })
    assert.deepEqual(runLabels(dup), ['A', 'B', 'B', 'P', 'C'])
    assert.notEqual(dup.before[2], dup.before[1])
    assert.notEqual(dup.before[2].body, dup.before[1].body, 'a deep copy')
    const dupAfter = duplicateSection(c, { kind: 'section', list: 'after', index: 0 })
    assert.deepEqual(runLabels(dupAfter), ['A', 'B', 'P', 'C', 'C'])
  })
})

describe('rows', () => {
  const c = { ...page(['A'], []), before: [sec('A', { bullets: ['one', 'two', 'three'], steps: [['s1', 't1'], ['s2', 't2']] })] }

  test('splitItemPath', () => {
    assert.deepEqual(splitItemPath('before.0.bullets.2'), { list: 'before.0.bullets', index: 2 })
    assert.deepEqual(splitItemPath('proofs.1'), { list: 'proofs', index: 1 })
    assert.equal(splitItemPath('h1'), null)
  })

  test('move rows within a list', () => {
    assert.deepEqual(moveItem(c, 'before.0.bullets', 0, 2).before[0].bullets, ['two', 'three', 'one'])
    assert.deepEqual(moveItem(c, 'before.0.bullets', 2, 0).before[0].bullets, ['three', 'one', 'two'])
    assert.deepEqual(moveItem(c, 'before.0.steps', 1, 0).before[0].steps, [['s2', 't2'], ['s1', 't1']])
    assert.equal(moveItem(c, 'before.0.bullets', 1, 1), c)
    assert.equal(moveItem(c, 'before.0.bullets', 0, 3), c)
    assert.deepEqual(moveItem(c, 'related', 0, 1).related.map(r => r.label), ['B', 'A'])
  })

  test('insert creates a missing list', () => {
    const p = page(['A'], [])
    assert.deepEqual(insertItem(p, 'before.0.bullets', 0, '').before[0].bullets, [''])
    assert.deepEqual(insertItem(c, 'before.0.bullets', 1, 'new').before[0].bullets, ['one', 'new', 'two', 'three'])
    assert.equal(insertItem(c, 'proofs', 1, { name: 'New', summary: '', sign: ['', ''] }).proofs.length, 2)
  })

  test('removing the last row of a section list removes the list; proofs and related may be empty', () => {
    let next = removeItem(c, 'before.0.steps', 0)
    next = removeItem(next, 'before.0.steps', 0)
    assert.equal('steps' in next.before[0], false)
    const noProofs = removeItem(c, 'proofs', 0)
    assert.deepEqual(noProofs.proofs, [])
    assert.deepEqual(removeItem(removeItem(c, 'related', 0), 'related', 0).related, [])
    assert.equal(removeItem(c, 'before.0.bullets', 7), c)
  })
})

describe('inline nodes', () => {
  test('normalize merges text and identical marks, drops empties, unnests links', () => {
    assert.deepEqual(normalizeNodes([{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }]), [{ type: 'text', text: 'ab' }])
    assert.deepEqual(normalizeNodes([{ type: 'bold', children: [{ type: 'text', text: 'a' }] }, { type: 'bold', children: [{ type: 'text', text: 'b' }] }]), [{ type: 'bold', children: [{ type: 'text', text: 'ab' }] }])
    assert.deepEqual(normalizeNodes([{ type: 'italic', children: [] }, { type: 'text', text: '' }]), [])
    assert.deepEqual(
      normalizeNodes([{ type: 'link', href: '/a', children: [{ type: 'link', href: '/b', children: [{ type: 'text', text: 'x' }] }] }]),
      [{ type: 'link', href: '/a', children: [{ type: 'text', text: 'x' }] }],
    )
    assert.equal(normalizeNodes([{ type: 'link', href: '/a', children: [{ type: 'text', text: 'a' }] }, { type: 'link', href: '/b', children: [{ type: 'text', text: 'b' }] }]).length, 2, 'different links stay apart')
  })

  test('split cuts through marks', () => {
    const nodes = parse('one **two three** four')
    assert.equal(nodesLength(nodes), 'one two three four'.length)
    const [l, r] = splitNodes(nodes, 7)
    assert.equal(serialize(l), 'one **two**')
    assert.equal(serialize(r), '** three** four')
    assert.deepEqual(splitNodes(nodes, 0), [[], nodes])
    assert.deepEqual(splitNodes(nodes, 18), [nodes, []])
  })

  test('trim', () => {
    assert.equal(serialize(trimNodes(parse('  **  hi  **  '))), '**hi**')
    assert.deepEqual(trimNodes(parse('   ')), [])
  })
})

describe('split, join and paste', () => {
  const c = { ...page(['A'], []), before: [sec('A', { body: ['Hello world', 'Second'], bullets: ['Make **it bold** now'] })] }

  test('flow rows are paragraphs and bullets only', () => {
    assert.equal(isFlowRow('before.0.body.1'), true)
    assert.equal(isFlowRow('after.3.bullets.0'), true)
    assert.equal(isFlowRow('before.0.steps.0.1'), false)
    assert.equal(isFlowRow('lead'), false)
  })

  test('Enter in the middle splits; the space stays at the end of the first row and the new row starts at its word', () => {
    const { content, caret } = splitRow(c, 'before.0.body.0', 5, codec)
    assert.deepEqual(content.before[0].body, ['Hello ', 'world', 'Second'])
    assert.deepEqual(caret, { path: 'before.0.body.1', offset: 0 })
    assert.deepEqual(splitRow(c, 'before.0.body.0', 6, codec).content.before[0].body, ['Hello ', 'world', 'Second'], 'the caret after the space cuts in the same place')
  })

  test('Enter at the start and end makes an empty row', () => {
    assert.deepEqual(splitRow(c, 'before.0.body.0', 0, codec).content.before[0].body, ['', 'Hello world', 'Second'])
    assert.deepEqual(splitRow(c, 'before.0.body.1', 6, codec).content.before[0].body, ['Hello world', 'Second', ''])
  })

  test('Enter inside bold keeps bold on both sides', () => {
    const { content } = splitRow(c, 'before.0.bullets.0', 7, codec)
    assert.deepEqual(content.before[0].bullets, ['Make **it **', '**bold** now'])
  })

  test('Backspace at the start joins onto the row before', () => {
    const joined = joinWithPrevious(c, 'before.0.body.1', codec)
    assert.ok(joined)
    assert.deepEqual(joined.content.before[0].body, ['Hello worldSecond'])
    assert.deepEqual(joined.caret, { path: 'before.0.body.0', offset: 11 })
    assert.equal(joinWithPrevious(c, 'before.0.body.0', codec), null, 'the first row has nothing to join')
  })

  test('split then join gets back the original', () => {
    const { content } = splitRow(c, 'before.0.bullets.0', 4, codec)
    const back = joinWithPrevious(content, 'before.0.bullets.1', codec)
    assert.ok(back)
    assert.deepEqual(back.content.before[0].bullets, ['Make **it bold** now'])
    assert.deepEqual(back.caret, { path: 'before.0.bullets.0', offset: 5 }, 'the caret lands before the word that moved back')
  })

  test('joining two bold edges merges them', () => {
    const p = { ...c, before: [sec('A', { body: ['a **b**', '**c** d'] })] }
    const joined = joinWithPrevious(p, 'before.0.body.1', codec)
    assert.deepEqual(joined?.content.before[0].body, ['a **bc** d'])
  })

  test('joining away the last bullet leaves the list', () => {
    const p = { ...c, before: [sec('A', { bullets: ['one', ''] })] }
    const joined = joinWithPrevious(p, 'before.0.bullets.1', codec)
    assert.deepEqual(joined?.content.before[0].bullets, ['one'])
    assert.deepEqual(joined?.caret, { path: 'before.0.bullets.0', offset: 3 })
  })

  test('Delete at the end pulls the next row up', () => {
    const joined = joinWithNext(c, 'before.0.body.0', codec)
    assert.deepEqual(joined?.content.before[0].body, ['Hello worldSecond'])
    assert.equal(joinWithNext(c, 'before.0.body.1', codec), null)
  })

  test('paste one line goes in at the caret', () => {
    const { content, caret } = pasteLines(c, 'before.0.body.0', 6, ['big '], codec)
    assert.equal(content.before[0].body?.[0], 'Hello big world')
    assert.deepEqual(caret, { path: 'before.0.body.0', offset: 10 })
  })

  test('paste several lines makes rows, dropping blank lines', () => {
    const { content, caret } = pasteLines(c, 'before.0.body.0', 6, ['one', '', 'two', 'three'], codec)
    assert.deepEqual(content.before[0].body, ['Hello one', 'two', 'threeworld', 'Second'])
    assert.deepEqual(caret, { path: 'before.0.body.2', offset: 5 })
  })

  test('paste into a bullet keeps the marks after the caret', () => {
    const { content } = pasteLines(c, 'before.0.bullets.0', 5, ['a', 'b'], codec)
    assert.deepEqual(content.before[0].bullets, ['Make a', 'b**it bold** now'])
  })
})

describe('changing a section type', () => {
  const kinds: SectionKind[] = ['text', 'bullets', 'steps', 'faq']

  test('steps and questions convert both ways without loss', () => {
    const steps: Section = { heading: 'S', steps: [['Call', 'We *talk*'], ['Build', 'I build']] }
    const faq = convertSection(steps, 'faq', codec)
    assert.deepEqual(faq.faq, steps.steps)
    assert.deepEqual(convertSection(faq, 'steps', codec), steps)
  })

  test('text and bullets convert both ways without loss', () => {
    const text = sec('T', { body: ['one', 'two *x*'] })
    const bullets = convertSection(text, 'bullets', codec)
    assert.deepEqual(bullets, { heading: 'T', bullets: ['one', 'two *x*'] })
    assert.deepEqual(convertSection(bullets, 'text', codec), text)
  })

  test('a step heading with nowhere to go is kept in bold', () => {
    const steps = sec('S', { body: ['Intro'], steps: [['Call', 'We talk'], ['', 'Only text'], ['Only head', '']] })
    assert.deepEqual(convertSection(steps, 'bullets', codec).bullets, ['**Call** We talk', 'Only text', '**Only head**'])
    assert.deepEqual(convertSection(steps, 'bullets', codec).body, ['Intro'], 'the intro paragraph stays')
    assert.deepEqual(convertSection(steps, 'text', codec).body, ['Intro', '**Call** We talk', 'Only text', '**Only head**'])
  })

  test('questions show no paragraphs, so paragraphs become answers', () => {
    const bullets = sec('B', { body: ['Intro'], bullets: ['one'] })
    const faq = convertSection(bullets, 'faq', codec)
    assert.deepEqual(faq.faq, [['', 'Intro'], ['', 'one']])
    assert.equal('body' in faq, false)
  })

  test('an empty section gets one row to type in', () => {
    const empty: Section = { heading: 'E' }
    assert.deepEqual(convertSection(empty, 'bullets', codec).bullets, [''])
    assert.deepEqual(convertSection(empty, 'steps', codec).steps, [['', '']])
    assert.deepEqual(convertSection(empty, 'faq', codec).faq, [['', '']])
  })

  test('every conversion keeps the heading, the link and the picture, and lands on the asked kind', () => {
    const extras = { more: { href: '/m', label: 'More' }, image: { image: '/i.jpg', alt: 'A picture' } }
    const samples: Section[] = [
      sec('T', { body: ['p1', 'p2'], ...extras }),
      sec('B', { body: ['intro'], bullets: ['b1', 'b2'], ...extras }),
      { heading: 'S', steps: [['h', 't']], ...extras },
      { heading: 'F', faq: [['q', 'a']], ...extras },
    ]
    for (const s of samples) {
      for (const to of kinds) {
        const next = convertSection(s, to, codec)
        assert.equal(sectionKind(next), to, `${s.heading} to ${to}`)
        assert.equal(next.heading, s.heading)
        assert.deepEqual(next.more, extras.more)
        assert.deepEqual(next.image, extras.image)
        const text = JSON.stringify(next)
        for (const piece of ['p1', 'p2', 'intro', 'b1', 'b2', 'h', 't', 'q', 'a']) {
          if (JSON.stringify(s).includes(`"${piece}"`)) assert.ok(text.includes(piece), `${piece} survives ${s.heading} to ${to}`)
        }
      }
    }
  })

  test('changeSectionKind on the page, and the proofs block is left alone', () => {
    const c = page(['A'], ['C'])
    const next = changeSectionKind(c, { kind: 'section', list: 'after', index: 0 }, 'bullets', codec)
    assert.deepEqual(next.after[0].bullets, ['C body'])
    assert.equal(changeSectionKind(c, { kind: 'proofs' }, 'faq', codec), c)
    assert.equal(changeSectionKind(c, { kind: 'section', list: 'before', index: 0 }, 'text', codec), c)
  })
})

describe('field names', () => {
  const c = { ...page(['Signs it has outgrown you'], ['']), proofs: [{ name: 'Playday', summary: '', sign: ['Full', ''] as [string, string] }] }
  test('read plainly', () => {
    assert.equal(describePath(c, 'h1'), 'Headline')
    assert.equal(describePath(c, 'before.0.bullets.2'), '“Signs it has outgrown you”, bullet 3')
    assert.equal(describePath(c, 'after.0.heading'), 'Section 3, heading', 'an untitled section is named by its place in the run')
    assert.equal(describePath(c, 'after.0.steps.1.0'), 'Section 3, step 2 title')
    assert.equal(describePath(c, 'proofs.0.shot.alt'), '“Playday”, screenshot description')
    assert.equal(describePath(c, 'related.1.href'), 'Related link 2, address')
  })
})

describe('with the shared inline codec', () => {
  const real: InlineCodec = { parse: parseInline, serialize: serializeInline }
  const base = page(['A'], [])
  const withBody = (body: string[]): LandingContent => ({ ...base, before: [sec('A', { body })] })

  test('split keeps escapes, links and marks intact on both sides', () => {
    const c = withBody(['Save \\*20% on [the **first** month](/pricing) today'])
    const text = stripInline(c.before[0].body?.[0] ?? '')
    assert.equal(text, 'Save *20% on the first month today')
    const at = text.indexOf('first') + 2
    const { content } = splitRow(c, 'before.0.body.0', at, real)
    const [left, right] = content.before[0].body ?? []
    assert.equal(stripInline(left) + stripInline(right), text)
    assert.deepEqual(parseInline(left), [{ type: 'text', text: 'Save *20% on ' }, { type: 'link', href: '/pricing', children: [{ type: 'text', text: 'the ' }, { type: 'bold', children: [{ type: 'text', text: 'fi' }] }] }])
    assert.deepEqual(parseInline(right)[0], { type: 'link', href: '/pricing', children: [{ type: 'bold', children: [{ type: 'text', text: 'rst' }] }, { type: 'text', text: ' month' }] })
    const back = joinWithPrevious(content, 'before.0.body.1', real)
    assert.equal(back?.content.before[0].body?.[0], c.before[0].body?.[0], 'split and join round-trip exactly')
  })

  test('pasted text with markup characters stays literal', () => {
    const c = withBody(['Hello'])
    const { content } = pasteLines(c, 'before.0.body.0', 5, [' *not italic* [nor](a link)', 'second \\ line'], real)
    const [first, second] = content.before[0].body ?? []
    assert.equal(stripInline(first), 'Hello *not italic* [nor](a link)')
    assert.equal(stripInline(second), 'second \\ line')
    assert.deepEqual(parseInline(first), [{ type: 'text', text: 'Hello *not italic* [nor](a link)' }])
  })

  test('Enter then Backspace gives back the text exactly, at every place in paragraphs and bullets', () => {
    const samples = [
      'Should I just pick a ready-made app? If one fits, use it. It costs less to start.',
      'Customers with their bookings, payments and messages in one place.',
      'Make **it bold** and *this* too, then [read the guide](/articles/guide) here.',
      'Two  spaces, a trailing one ',
      ' a leading one',
      'Price \\*not italic\\* and \\[brackets]',
    ]
    for (const list of ['body', 'bullets'] as const) {
      for (const sample of samples) {
        const start = withBody([])
        const c2: LandingContent = { ...start, before: [{ heading: 'A', [list]: ['before', sample, 'after'] }] }
        const original = c2.before[0][list]?.[1] ?? ''
        const length = stripInline(original).length
        for (let at = 0; at <= length; at++) {
          const split = splitRow(c2, `before.0.${list}.1`, at, real)
          const rows = split.content.before[0][list] ?? []
          assert.equal(rows.length, 4, `${list} split at ${at}`)
          assert.equal(stripInline(rows[1]) + stripInline(rows[2]), stripInline(original), `no character lost or added at ${at}`)
          const joined = joinWithPrevious(split.content, split.caret.path, real)
          assert.ok(joined)
          assert.deepEqual(joined.content.before[0][list], ['before', serializeInline(parseInline(original)), 'after'], `${list} "${sample}" at ${at}`)
          assert.deepEqual(joined.caret.path, `before.0.${list}.1`)
        }
      }
    }
  })

  test('a cut inside a word adds no space, and Backspace puts the word back together', () => {
    const c2 = withBody(['Customers with their'])
    const split = splitRow(c2, 'before.0.body.0', 5, real)
    assert.deepEqual(split.content.before[0].body, ['Custo', 'mers with their'])
    assert.deepEqual(joinWithPrevious(split.content, 'before.0.body.1', real)?.content.before[0].body, ['Customers with their'])
    const atSpace = splitRow(c2, 'before.0.body.0', 14, real)
    assert.deepEqual(atSpace.content.before[0].body, ['Customers with ', 'their'])
    assert.deepEqual(joinWithPrevious(atSpace.content, 'before.0.body.1', real)?.content.before[0].body, ['Customers with their'])
  })

  test('a step heading with a star keeps it when it becomes bold text', () => {
    const steps: Section = { heading: 'S', steps: [['5* service', 'We *talk*']] }
    const [bullet] = convertSection(steps, 'bullets', real).bullets ?? []
    assert.deepEqual(parseInline(bullet), [{ type: 'bold', children: [{ type: 'text', text: '5* service' }] }, { type: 'text', text: ' We ' }, { type: 'italic', children: [{ type: 'text', text: 'talk' }] }])
  })
})

