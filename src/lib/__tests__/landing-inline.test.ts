import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { isSafeHref, normalizeInline, parseInline, serializeInline, stripInline } from '@/components/landing/inline'
import { LANDING_PAGES } from '@/components/landing/registry'
import type { InlineNode } from '@/components/landing/types'

const t = (text: string): InlineNode => ({ type: 'text', text })
const b = (...children: InlineNode[]): InlineNode => ({ type: 'bold', children })
const i = (...children: InlineNode[]): InlineNode => ({ type: 'italic', children })
const a = (href: string, ...children: InlineNode[]): InlineNode => ({ type: 'link', href, children })

function plain(nodes: InlineNode[]): string {
  return nodes.map(n => (n.type === 'text' ? n.text : plain(n.children))).join('')
}

// Each character with the marks it is drawn with. Two trees that look the same on the page give the same list.
function look(nodes: InlineNode[], marks = { bold: false, italic: false, href: '' }, out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.type === 'text') for (const ch of n.text) out.push(`${ch}|${marks.bold ? 'B' : ''}${marks.italic ? 'I' : ''}|${marks.href}`)
    else if (n.type === 'link') look(n.children, { ...marks, href: marks.href || n.href }, out)
    else look(n.children, { ...marks, [n.type]: true }, out)
  }
  return out
}

describe('isSafeHref', () => {
  test('allows paths on this site, anchors, http, https, mailto and tel', () => {
    for (const href of ['/', '/book', '/articles/why-custom?x=1#top', '#', '#book', 'https://playday.com', 'HTTPS://PLAYDAY.COM/a_(b)', 'http://x.y', 'mailto:alex@example.com', 'tel:+12125550100']) {
      assert.equal(isSafeHref(href), true, href)
    }
  })
  test('allows dots inside a segment name, and // after the path', () => {
    for (const href of ['/.well-known/x', '/a.b', '/a..b', '/...', '/file.', '/book?next=//x', '/book#//x', '/book?a=/../b']) {
      assert.equal(isSafeHref(href), true, href)
    }
  })
  test('refuses a path with an empty or dot segment, which could resolve to //host', () => {
    for (const href of [
      '/../..//evil.example',
      '/.//evil.example',
      '/a//evil.example',
      '/./book',
      '/../book',
      '/a/./b',
      '/a/../b',
      '/a/.',
      '/a/..',
      '/.',
      '/..',
      '/%2e%2e//evil.example',
      '/%2E/book',
      '/.%2e/book',
      '/%2e./book',
      '/a/%2e%2E?x',
      '/..#top',
    ]) {
      assert.equal(isSafeHref(href), false, href)
    }
  })
  test('refuses everything else', () => {
    for (const href of [
      '',
      '//evil.example',
      '///evil.example',
      '/\\evil.example',
      '\\\\evil.example',
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'java\tscript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:x',
      'ftp://example.com',
      'example.com',
      'book',
      '?q=1',
      ' /book',
      '\n/book',
      '/bo ok',
      '/book\u0000',
      '/book\u007f',
      '/book\u0085',
      'https:/one-slash',
      'https://',
      'mailto:',
      'tel:',
    ]) {
      assert.equal(isSafeHref(href), false, JSON.stringify(href))
    }
  })
})

describe('parseInline', () => {
  test('plain text is one text node, the empty string is no nodes', () => {
    assert.deepEqual(parseInline('Hello (there), it’s fine.'), [t('Hello (there), it’s fine.')])
    assert.deepEqual(parseInline(''), [])
  })

  test('reads the three marks', () => {
    assert.deepEqual(parseInline('a **b** c'), [t('a '), b(t('b')), t(' c')])
    assert.deepEqual(parseInline('a *b* c'), [t('a '), i(t('b')), t(' c')])
    assert.deepEqual(parseInline('see [the article](/articles/x) now'), [t('see '), a('/articles/x', t('the article')), t(' now')])
    assert.deepEqual(parseInline('[mail](mailto:a@b.co)'), [a('mailto:a@b.co', t('mail'))])
  })

  test('nests marks, in the canonical order', () => {
    assert.deepEqual(parseInline('**a *b* c**'), [b(t('a '), i(t('b')), t(' c'))])
    assert.deepEqual(parseInline('***both***'), [b(i(t('both')))])
    // Italic never holds bold in the stored form, so a star inside italic always closes it. Bold italic is spelled ***b***.
    assert.deepEqual(parseInline('*a **b** c*'), [i(t('a b c'))])
    assert.deepEqual(parseInline('*a ****b**** c*'), [i(t('a ')), b(i(t('b'))), i(t(' c'))])
    assert.deepEqual(parseInline('[**bold** and *it*](/x)'), [a('/x', b(t('bold')), t(' and '), i(t('it')))])
    // A link inside bold comes back with the bold inside the link.
    assert.deepEqual(parseInline('**see [here](/x)**'), [b(t('see ')), a('/x', b(t('here')))])
    assert.deepEqual(parseInline('*see [a *b* c](/x)*'), [i(t('see ')), a('/x', i(t('a b c')))])
  })

  test('splits runs of stars where marks meet', () => {
    assert.deepEqual(parseInline('**a*****b**'), [b(t('a')), t('*'), b(t('b'))])
    assert.deepEqual(parseInline('**a***b*'), [b(t('a')), i(t('b'))])
    assert.deepEqual(parseInline('*a***b**'), [i(t('a')), b(t('b'))])
    assert.deepEqual(parseInline('***a****b*'), [b(i(t('a'))), i(t('b'))])
    assert.deepEqual(parseInline('*a****b***'), [i(t('a')), b(i(t('b')))])
  })

  test('backslash escapes the six mark characters and nothing else', () => {
    assert.deepEqual(parseInline('\\*not italic\\*'), [t('*not italic*')])
    assert.deepEqual(parseInline('\\[x\\](/y)'), [t('[x](/y)')])
    assert.deepEqual(parseInline('\\(\\)\\\\'), [t('()\\')])
    assert.deepEqual(parseInline('C:\\path \\n'), [t('C:\\path \\n')])
    assert.deepEqual(parseInline('ends with \\'), [t('ends with \\')])
    assert.deepEqual(parseInline('**a\\*b**'), [b(t('a*b'))])
    assert.deepEqual(parseInline('[a\\]b](/x\\)y)'), [a('/x)y', t('a]b'))])
  })

  test('keeps malformed marks as literal text without losing a character', () => {
    const cases: [string, InlineNode[]][] = [
      ['**unclosed', [t('**unclosed')]],
      ['*unclosed', [t('*unclosed')]],
      ['closed**', [t('closed**')]],
      ['****', [t('****')]],
      ['**', [t('**')]],
      ['*', [t('*')]],
      ['a * b', [t('a * b')]],
      ['***a**', [t('*'), b(t('a'))]],
      ['**a*', [t('*'), i(t('a'))]],
      ['[label]', [t('[label]')]],
      ['[label](/x', [t('[label](/x')]],
      ['[label] (/x)', [t('[label] (/x)')]],
      ['[](/x)', [t('[](/x)')]],
      ['[label]()', [t('[label]()')]],
      ['[[a](/x)', [t('['), a('/x', t('a'))]],
      ['[a [b](/x)', [t('[a '), a('/x', t('b'))]],
      ['[**a](/x)**', [a('/x', t('**a')), t('**')]],
      ['](/x)', [t('](/x)')]],
      ['[', [t('[')]],
      [']', [t(']')]],
    ]
    for (const [input, expected] of cases) assert.deepEqual(parseInline(input), expected, input)
  })

  test('keeps a link with an unsafe target as literal text', () => {
    assert.deepEqual(parseInline('[x](javascript:alert(1))'), [t('[x](javascript:alert(1))')])
    assert.deepEqual(parseInline('[x](//evil.example)'), [t('[x](//evil.example)')])
    assert.deepEqual(parseInline('[x](/\\\\evil.example)'), [t('[x](/\\evil.example)')])
    assert.deepEqual(parseInline('[**x**](data:text/html,1)'), [t('['), b(t('x')), t('](data:text/html,1)')])
    assert.deepEqual(parseInline('[x](/a b)'), [t('[x](/a b)')])
  })

  test('never nests a link inside a link', () => {
    assert.deepEqual(parseInline('[a [b](/inner) c](/outer)'), [t('[a '), a('/inner', t('b')), t(' c](/outer)')])
  })

  test('always returns the canonical form', () => {
    for (const input of ['**a*b***', '***a*b**', '*a **b** c*', '**[x](/a)**', '[a](/x)[b](/x)', '**a** **b**']) {
      const parsed = parseInline(input)
      assert.deepEqual(normalizeInline(parsed), parsed, input)
    }
  })

  test('stays fast on long hostile input', () => {
    const started = Date.now()
    const hostile = ['*'.repeat(5000), '['.repeat(5000), '[**'.repeat(2000), '*a **b [c '.repeat(1000), '[*'.repeat(2500) + '](/x)'.repeat(10)]
    for (const input of hostile) {
      const parsed = parseInline(input)
      assert.equal(plain(parsed).replace(/[*[\]()]/g, '').length <= input.length, true)
    }
    assert.ok(Date.now() - started < 3000, `took ${Date.now() - started}ms`)
  })
})

describe('normalizeInline', () => {
  test('merges text, drops empty marks and same-kind nesting, puts links outside', () => {
    assert.deepEqual(normalizeInline([t('a'), t(''), t('b')]), [t('ab')])
    assert.deepEqual(normalizeInline([b(), i(t('')), t('x')]), [t('x')])
    assert.deepEqual(normalizeInline([b(t('a'), b(t('b')))]), [b(t('ab'))])
    assert.deepEqual(normalizeInline([b(t('a')), b(t('b'))]), [b(t('ab'))])
    assert.deepEqual(normalizeInline([i(b(t('x')))]), [b(i(t('x')))])
    assert.deepEqual(normalizeInline([b(a('/x', t('y')))]), [a('/x', b(t('y')))])
    assert.deepEqual(normalizeInline([a('/x', t('a'), a('/y', t('b')))]), [a('/x', t('ab'))])
    assert.deepEqual(normalizeInline([a('javascript:x', b(t('y')))]), [b(t('y'))])
  })
})

describe('serializeInline', () => {
  test('writes the marks', () => {
    assert.equal(serializeInline([t('a '), b(t('b')), t(' '), i(t('c')), t(' '), a('/d', t('d'))]), 'a **b** *c* [d](/d)')
  })

  test('escapes only what could be read as a mark', () => {
    assert.equal(serializeInline([t('5 * 3 [x] (y) \\')]), '5 \\* 3 \\[x] (y) \\\\')
    assert.equal(serializeInline([a('/x', t('a]b'))]), '[a\\]b](/x)')
    assert.equal(serializeInline([a('https://en.wikipedia.org/wiki/A_(b)', t('w'))]), '[w](https://en.wikipedia.org/wiki/A_\\(b\\))')
  })

  test('round trips hand-picked trees', () => {
    const trees: InlineNode[][] = [
      [t('plain')],
      [b(i(t('x')))],
      [b(t('a'), i(t('b')))],
      [b(i(t('a')), t('b'))],
      [b(t('a')), i(t('b'))],
      [i(t('a')), b(t('b'))],
      [b(t('a'), i(t('b'))), i(t('c'))],
      [i(t('a')), b(i(t('b')), t('c'))],
      [a('/x', b(t('a'), i(t('b'))), i(t('c')))],
      [a('/x', t('a')), a('/y', t('b'))],
      [t('*'), b(t('*')), i(t('[')), a('/x', t(']')), t('\\')],
      [t('trailing \\'), b(t('x'))],
      [a('/a(b)c', t('p'))],
    ]
    for (const tree of trees) assert.deepEqual(parseInline(serializeInline(tree)), normalizeInline(tree), serializeInline(tree))
  })

  // A seeded generator, so a failure always reproduces.
  function random(seed: number) {
    let s = seed
    return () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff
      return s / 0x7fffffff
    }
  }
  const ALPHABET = ['a', 'b', ' ', '*', '**', '[', ']', '(', ')', '\\', '](', 'x y', '’']
  const HREFS = ['/a', '/b?c=d', '#top', 'https://e.example/f_(g)', 'mailto:h@i.co', 'tel:+1', 'javascript:bad', '//bad', '/with\\slash']

  function randomTree(rnd: () => number, depth: number): InlineNode[] {
    const count = Math.floor(rnd() * 4)
    const nodes: InlineNode[] = []
    for (let k = 0; k < count; k++) {
      const pick = rnd()
      if (depth >= 4 || pick < 0.45) {
        let text = ''
        const len = Math.floor(rnd() * 4)
        for (let c = 0; c < len; c++) text += ALPHABET[Math.floor(rnd() * ALPHABET.length)]
        nodes.push(t(text))
      } else if (pick < 0.65) nodes.push(b(...randomTree(rnd, depth + 1)))
      else if (pick < 0.85) nodes.push(i(...randomTree(rnd, depth + 1)))
      else nodes.push(a(HREFS[Math.floor(rnd() * HREFS.length)], ...randomTree(rnd, depth + 1)))
    }
    return nodes
  }

  test('round trips 20,000 random trees to their canonical form, which looks the same', () => {
    const rnd = random(20261209)
    for (let n = 0; n < 20000; n++) {
      const tree = randomTree(rnd, 0)
      const canonical = normalizeInline(tree)
      const text = serializeInline(tree)
      assert.deepEqual(parseInline(text), canonical, `${n}: ${JSON.stringify(tree)} -> ${text}`)
      assert.deepEqual(normalizeInline(canonical), canonical)
      assert.equal(stripInline(text), plain(canonical))
      // Normalising never changes what a reader sees, apart from links with unsafe targets losing the link.
      const safe = (nodes: InlineNode[]): InlineNode[] =>
        nodes.flatMap(node => (node.type === 'text' ? [node] : node.type === 'link' && !isSafeHref(node.href) ? safe(node.children) : [{ ...node, children: safe(node.children) }]))
      assert.deepEqual(look(canonical), look(safe(tree)))
    }
  })

  test('random strings parse to a canonical tree that survives a second round trip', () => {
    const rnd = random(42)
    const chars = ['a', ' ', '*', '[', ']', '(', ')', '\\', '/', 'x', '#']
    for (let n = 0; n < 20000; n++) {
      let input = ''
      const len = Math.floor(rnd() * 24)
      for (let c = 0; c < len; c++) input += chars[Math.floor(rnd() * chars.length)]
      const parsed = parseInline(input)
      assert.deepEqual(normalizeInline(parsed), parsed, input)
      assert.deepEqual(parseInline(serializeInline(parsed)), parsed, input)
      // Without backslashes or parentheses no link can form, so only stars can go: every other character survives in order.
      if (!/[\\(]/.test(input)) assert.equal(plain(parsed).replace(/\*/g, ''), input.replace(/\*/g, ''), input)
    }
  })
})

describe('the landing page content', () => {
  function strings(value: unknown, path: string, out: [string, string][]): [string, string][] {
    if (typeof value === 'string') out.push([path, value])
    else if (Array.isArray(value)) value.forEach((v, k) => strings(v, `${path}.${k}`, out))
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) strings(v, path ? `${path}.${k}` : k, out)
    return out
  }

  test('has no marks today, so every string comes out of parse and strip unchanged', () => {
    let count = 0
    for (const page of LANDING_PAGES) {
      for (const [path, value] of strings(page, '', [])) {
        assert.equal(stripInline(value), value, `${page.path} ${path}`)
        assert.deepEqual(parseInline(value), value ? [t(value)] : [], `${page.path} ${path}`)
        count++
      }
    }
    assert.ok(count > 400, `only ${count} strings`)
  })

  test('every link in the content and every fixed link on the page passes isSafeHref', () => {
    const fixed = ['/', '/articles', '#content', '#book', '#ask', '/book?source=%2Fdance-studio-software', 'mailto:alexandergrantapp@gmail.com', `https://wa.me/12122038499?text=${encodeURIComponent('Hi Alex, I’d like to talk about my business.')}`]
    const fromContent = LANDING_PAGES.flatMap(page => [
      ...page.related.map(r => r.href),
      ...[...page.before, ...page.after].flatMap(s => (s.more ? [s.more.href] : [])),
      ...page.proofs.flatMap(p => (p.link ? [p.link.url] : [])),
    ])
    assert.ok(fromContent.length >= 30, `only ${fromContent.length} content links`)
    for (const href of [...fixed, ...fromContent]) assert.equal(isSafeHref(href), true, href)
  })
})
