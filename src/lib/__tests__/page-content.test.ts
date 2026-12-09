import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Prisma } from '@prisma/client'
import { LANDING_PAGES } from '@/components/landing/registry'
import { DANCE_STUDIO_SOFTWARE } from '@/components/landing/content/dance-studio-software'
import type { LandingContent } from '@/components/landing/types'
import { isSitePicturePath, MEDIA_NAME_RE, PAGE_CONTENT_MAX_CHARS, PUBLIC_PICTURES, unsafeInlineHref, validateLandingContent } from '@/lib/validators/page-content'
import { buildEditorState, cleanNote, isRevision, NOTE_MAX, pageContentTag, pageListRow, type PageRow } from '@/lib/services/page-content'

const PATH = DANCE_STUDIO_SOFTWARE.path

function page(): LandingContent {
  return structuredClone(DANCE_STUDIO_SOFTWARE)
}

/** The content as an editor might send it, unchecked. */
function loose(edit: (c: Record<string, unknown> & LandingContent) => void): unknown {
  const c = page() as Record<string, unknown> & LandingContent
  edit(c)
  return c
}

function issuePaths(input: unknown, mode: 'draft' | 'publish' = 'publish', path = PATH): string[] {
  const result = validateLandingContent(input, mode, path)
  return result.ok ? [] : result.issues.map(i => i.path)
}

function ok(input: unknown, mode: 'draft' | 'publish' = 'publish'): LandingContent {
  const result = validateLandingContent(input, mode, PATH)
  if (!result.ok) assert.fail(`expected valid, got ${JSON.stringify(result.issues)}`)
  return result.content
}

describe('validateLandingContent: good content', () => {
  test('every page in the registry passes the strict rules unchanged', () => {
    for (const code of LANDING_PAGES) {
      const result = validateLandingContent(structuredClone(code), 'publish', code.path)
      assert.ok(result.ok, `${code.path}: ${JSON.stringify(!result.ok && result.issues)}`)
      assert.deepEqual(result.content, code)
    }
  })

  test('trims strings', () => {
    assert.equal(ok(loose(c => (c.h1 = '  A headline  '))).h1, 'A headline')
  })

  test('optional parts can be added: more, image, quote, link, shot', () => {
    const content = ok(
      loose(c => {
        c.before[0].more = { href: '/articles/booking', label: 'Read more' }
        c.before[0].image = { image: '/media/abcdefgh12345678.webp', alt: 'A class' }
      }),
    )
    assert.deepEqual(content.before[0].more, { href: '/articles/booking', label: 'Read more' })
    assert.equal(content.before[0].image?.image, '/media/abcdefgh12345678.webp')
  })

  test('optional parts can be left out', () => {
    const content = ok(
      loose(c => {
        delete c.proofs[0].quote
        delete c.proofs[0].link
        delete c.proofs[0].shot
      }),
    )
    assert.equal(content.proofs[0].quote, undefined)
  })

  test('newlines are kept in a paragraph', () => {
    assert.equal(ok(loose(c => (c.after[0].body = ['One line\nand the next']))).after[0].body?.[0], 'One line\nand the next')
  })
})

describe('validateLandingContent: strict and lenient', () => {
  test('publish refuses an empty or blank required string', () => {
    assert.deepEqual(issuePaths(loose(c => (c.h1 = ''))), ['h1'])
    assert.deepEqual(issuePaths(loose(c => (c.title = '   '))), ['title'])
    assert.deepEqual(issuePaths(loose(c => (c.proofs[0].sign[0] = ''))), ['proofs.0.sign.0'])
    assert.deepEqual(issuePaths(loose(c => (c.after[1].faq![0][1] = ''))), ['after.1.faq.0.1'])
  })

  test('a draft may have empty strings', () => {
    const draft = loose(c => {
      c.h1 = ''
      c.lead = '  '
      c.proofs[0].sign = ['', '']
      c.related[0] = { href: '', label: '' }
      c.before[0].image = { image: '', alt: '' }
    })
    assert.equal(ok(draft, 'draft').h1, '')
    assert.equal(ok(draft, 'draft').lead, '')
    assert.ok(issuePaths(draft, 'publish').length >= 5)
  })

  test('a draft still has the same shape and limits', () => {
    assert.deepEqual(issuePaths(loose(c => (c.title = 'x'.repeat(121))), 'draft'), ['title'])
    assert.deepEqual(issuePaths(loose(c => (c.proofs[0].sign = ['a'] as unknown as [string, string])), 'draft'), ['proofs.0.sign.1'])
    assert.deepEqual(issuePaths(loose(c => (c.related[0].href = 'javascript:alert(1)')), 'draft'), ['related.0.href'])
    assert.deepEqual(issuePaths(loose(c => (c.proofs[0].shot!.image = 'https://evil.example/x.jpg')), 'draft'), ['proofs.0.shot.image'])
    assert.deepEqual(issuePaths(loose(c => (c.lead = '[x](javascript:alert(1))')), 'draft'), ['lead'])
  })

  test('a missing required key is refused in both modes', () => {
    for (const mode of ['draft', 'publish'] as const) {
      assert.deepEqual(issuePaths(loose(c => delete (c as Record<string, unknown>).crumb), mode), ['crumb'])
    }
  })
})

describe('validateLandingContent: limits', () => {
  test('length caps', () => {
    assert.deepEqual(issuePaths(loose(c => (c.title = 'x'.repeat(121)))), ['title'])
    assert.deepEqual(issuePaths(loose(c => (c.title = 'x'.repeat(120)))), [])
    assert.deepEqual(issuePaths(loose(c => (c.description = 'x'.repeat(321)))), ['description'])
    assert.deepEqual(issuePaths(loose(c => (c.h1 = 'x'.repeat(201)))), ['h1'])
    assert.deepEqual(issuePaths(loose(c => (c.before[1].body = ['x'.repeat(2001)]))), ['before.1.body.0'])
    assert.deepEqual(issuePaths(loose(c => (c.before[1].body = ['x'.repeat(2000)]))), [])
  })

  test('row caps', () => {
    assert.deepEqual(issuePaths(loose(c => (c.before[0].bullets = Array(31).fill('A bullet')))), ['before.0.bullets'])
    assert.deepEqual(issuePaths(loose(c => (c.before[0].bullets = Array(30).fill('A bullet')))), [])
    assert.deepEqual(issuePaths(loose(c => (c.after[2].steps = Array(31).fill(['A', 'B'])))), ['after.2.steps'])
    assert.deepEqual(issuePaths(loose(c => (c.before = Array(31).fill({ heading: 'A section' })))), ['before'])
    assert.deepEqual(issuePaths(loose(c => (c.proofs = Array(13).fill(c.proofs[0])))), ['proofs'])
    assert.deepEqual(issuePaths(loose(c => (c.proofs = Array(12).fill(c.proofs[0])))), [])
    assert.deepEqual(issuePaths(loose(c => (c.related = Array(13).fill(c.related[0])))), ['related'])
  })

  test('two-item rows must have exactly two items: a missing half is named, an extra item flags the row', () => {
    assert.deepEqual(issuePaths(loose(c => (c.proofs[0].sign = ['Full', 'Two', 'Three'] as unknown as [string, string]))), ['proofs.0.sign'])
    assert.deepEqual(issuePaths(loose(c => (c.proofs[0].quote = ['Only the words'] as unknown as [string, string]))), ['proofs.0.quote.1'])
    assert.deepEqual(issuePaths(loose(c => (c.after[2].steps![0] = ['A', 'B', 'C'] as unknown as [string, string]))), ['after.2.steps.0'])
    assert.deepEqual(issuePaths(loose(c => (c.after[1].faq![0] = ['Question?'] as unknown as [string, string]))), ['after.1.faq.0.1'])
  })

  test('the whole page has a size cap', () => {
    const huge = loose(c => {
      c.before = Array(30).fill({ heading: 'A section', bullets: Array(30).fill('x'.repeat(1000)) })
    })
    assert.ok(JSON.stringify(huge).length > PAGE_CONTENT_MAX_CHARS)
    assert.deepEqual(issuePaths(huge), [''])
  })

  test('control characters are refused, since Postgres jsonb cannot hold \\u0000', () => {
    assert.deepEqual(issuePaths(loose(c => (c.h1 = 'Dance\u0000 software'))), ['h1'])
    assert.deepEqual(issuePaths(loose(c => (c.lead = 'Bell\u0007'))), ['lead'])
  })

  test('bidi embedding, override and isolate controls are refused', () => {
    for (const ch of ['\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066', '\u2067', '\u2068', '\u2069']) {
      assert.deepEqual(issuePaths(loose(c => (c.title = `Price list ${ch}fdp.exe`))), ['title'], ch.codePointAt(0)?.toString(16))
      assert.deepEqual(issuePaths(loose(c => (c.related[0].label = `a${ch}b`)), 'draft'), ['related.0.label'])
    }
    assert.deepEqual(issuePaths(loose(c => (c.h1 = 'Left\u200Fmark and \u00A0space'))), [])
  })

  test('a lone surrogate (half an emoji) is refused, a whole emoji is fine', () => {
    assert.deepEqual(issuePaths(loose(c => (c.h1 = 'Dance \uD83D'))), ['h1'])
    assert.deepEqual(issuePaths(loose(c => (c.lead = '\uDE00 cut')), 'draft'), ['lead'])
    assert.deepEqual(issuePaths(loose(c => (c.after[1].faq![0][1] = 'Yes \uD83D\uDE00 \uDE00'))), ['after.1.faq.0.1'])
    const result = validateLandingContent(loose(c => (c.h1 = 'Dance \uD83D\uDE00')), 'publish', PATH)
    assert.ok(result.ok)
    const issue = validateLandingContent(loose(c => (c.h1 = 'Dance \uD83D')), 'publish', PATH)
    assert.ok(!issue.ok && /broken character/.test(issue.issues[0].message))
  })
})

describe('validateLandingContent: links', () => {
  const bad = ['javascript:alert(1)', 'JavaScript:alert(1)', '//evil.example', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', 'evil.example', '/\\evil.example', ' https://ok.example']
  const good = ['/articles/booking', '#book', 'https://example.com/a?b=c', 'http://example.com', 'mailto:hi@example.com', 'tel:+15551234567']

  test('section more, related and proof links refuse unsafe targets', () => {
    for (const href of bad.filter(h => h.trim() === h)) {
      assert.deepEqual(issuePaths(loose(c => (c.before[0].more = { href, label: 'More' }))), ['before.0.more.href'], href)
      assert.deepEqual(issuePaths(loose(c => (c.related[1].href = href))), ['related.1.href'], href)
      assert.deepEqual(issuePaths(loose(c => (c.proofs[1].link = { url: href, site: 'x' }))), ['proofs.1.link.url'], href)
    }
  })

  test('safe targets pass', () => {
    for (const href of good) {
      assert.deepEqual(issuePaths(loose(c => (c.before[0].more = { href, label: 'More' }))), [], href)
      assert.deepEqual(issuePaths(loose(c => (c.proofs[1].link = { url: href, site: 'x' }))), [], href)
    }
  })

  test('rich fields refuse a link with an unsafe target, wherever it sits', () => {
    assert.deepEqual(issuePaths(loose(c => (c.lead = 'See [this](javascript:alert(1)) now'))), ['lead'])
    assert.deepEqual(issuePaths(loose(c => (c.before[0].bullets![1] = '**[x](//evil.example)**'))), ['before.0.bullets.1'])
    assert.deepEqual(issuePaths(loose(c => (c.after[2].steps![0][1] = '[x](data:text/html,hi)'))), ['after.2.steps.0.1'])
    assert.deepEqual(issuePaths(loose(c => (c.after[1].faq![2][1] = 'Yes, [ask me](vbscript:x).'))), ['after.1.faq.2.1'])
    assert.deepEqual(issuePaths(loose(c => (c.proofs[0].summary = '[x](javascript:alert(1))'))), ['proofs.0.summary'])
    assert.deepEqual(issuePaths(loose(c => (c.before[1].body![0] = '[typo](htps://example.com)'))), ['before.1.body.0'])
  })

  test('rich fields accept safe links, escapes and brackets that are not links', () => {
    assert.deepEqual(issuePaths(loose(c => (c.lead = 'See **[pricing](/pricing)** or [mail](mailto:a@b.co) and *[call](tel:+1555)*.'))), [])
    assert.deepEqual(issuePaths(loose(c => (c.lead = 'The [wiki](https://en.wikipedia.org/wiki/Foo_\\(bar\\)) page'))), [])
    assert.deepEqual(issuePaths(loose(c => (c.lead = 'Prices [1] (see below) and \\[x\\](javascript:y)'))), [])
  })

  test('plain fields are text, so link syntax in them is only words', () => {
    assert.deepEqual(issuePaths(loose(c => (c.h1 = '[x](javascript:alert(1))'))), [])
  })

  test('unsafeInlineHref names the target', () => {
    assert.equal(unsafeInlineHref('a [b](javascript:c) d'), 'javascript:c')
    assert.equal(unsafeInlineHref('a [b](/c) d'), undefined)
    assert.equal(unsafeInlineHref('plain words'), undefined)
  })
})

describe('validateLandingContent: pictures', () => {
  const bad = [
    'https://evil.example/x.jpg',
    '//evil.example/x.jpg',
    '/videos/../secret.jpg',
    '/videos\\x.jpg',
    'javascript:x.jpg',
    'videos/x.jpg',
    '/x.svg',
    '/videos/x.jpg?w=1',
    '/videos/x.jpg#a',
    '/videos//x.jpg',
    '/videos/x',
    '/media/abc',
    '/media/abcdefgh12345678.svg',
    '/media/a/abcdefgh12345678.jpg',
    '/media/../abcdefgh12345678.jpg',
    'data:image/png;base64,AAAA',
    // Site paths with an image extension that the editor never offers.
    '/api/page-images.png',
    '/.env.jpg',
    '/images/a/b-c_d.PNG',
    '/x.jpeg',
    '/videos/playday.JPG',
    '/videos/playday.mp4',
    '/videos/not-there.jpg',
  ]
  const good = ['/videos/playday.jpg', '/videos/sewing-class.jpg', '/media/abcdefgh12345678.webp', '/media/AB_cd-EF12345678.jpg']

  test('isSitePicturePath allows only uploads and the library pictures', () => {
    for (const src of bad) assert.equal(isSitePicturePath(src), false, src)
    for (const src of good) assert.equal(isSitePicturePath(src), true, src)
    for (const picture of PUBLIC_PICTURES) assert.equal(isSitePicturePath(picture.src), true, picture.src)
  })

  test('every picture slot uses the rule', () => {
    assert.deepEqual(issuePaths(loose(c => (c.proofs[0].shot = { image: '//evil.example/x.jpg', alt: 'x' }))), ['proofs.0.shot.image'])
    assert.deepEqual(issuePaths(loose(c => (c.after[0].image = { image: 'https://evil.example/x.jpg', alt: 'x' }))), ['after.0.image.image'])
  })

  test('an upload name is what the upload route makes', () => {
    assert.ok(MEDIA_NAME_RE.test('aZ09_-aZ09_-aZ09.avif'))
    assert.ok(!MEDIA_NAME_RE.test('short.jpg'))
  })
})

describe('validateLandingContent: path and shape', () => {
  test('the path is pinned to the page being edited', () => {
    assert.deepEqual(issuePaths(loose(c => (c.path = '/wix-booking-alternative'))), ['path'])
    assert.deepEqual(issuePaths(page(), 'publish', '/wix-booking-alternative'), ['path'])
    assert.deepEqual(issuePaths(page(), 'draft', '/wix-booking-alternative'), ['path'])
    assert.deepEqual(issuePaths(loose(c => delete (c as Record<string, unknown>).path)), ['path'])
  })

  test('unknown keys are stripped at every level', () => {
    const content = ok(
      loose(c => {
        c.extra = 'x'
        ;(c.before[0] as Record<string, unknown>).onclick = 'x'
        ;(c.proofs[0] as Record<string, unknown>).html = '<b>x</b>'
        ;(c.proofs[0].link as Record<string, unknown>).target = '_blank'
        ;(c.related[0] as Record<string, unknown>).rel = 'x'
      }),
    )
    assert.ok(!('extra' in content))
    assert.ok(!('onclick' in content.before[0]))
    assert.ok(!('html' in content.proofs[0]))
    assert.ok(!('target' in (content.proofs[0].link ?? {})))
    assert.ok(!('rel' in content.related[0]))
  })

  test('null for an optional part is refused: leave the key out instead', () => {
    assert.deepEqual(issuePaths(loose(c => ((c.proofs[0] as Record<string, unknown>).quote = null))), ['proofs.0.quote'])
  })

  test('anything that is not a page object is refused', () => {
    for (const input of [null, undefined, 'x', 42, []]) {
      const result = validateLandingContent(input, 'draft', PATH)
      assert.equal(result.ok, false)
    }
  })
})

describe('page-content service, pure parts', () => {
  const T1 = new Date('2026-12-01T10:00:00.000Z')
  const T2 = new Date('2026-12-02T11:00:00.000Z')

  function row(over: Partial<PageRow> = {}): PageRow {
    return { path: PATH, draft: null, published: null, draftSavedAt: null, publishedAt: null, revision: 3, ...over }
  }
  const json = (c: LandingContent) => c as unknown as Prisma.JsonValue

  test('pageContentTag is per page', () => {
    assert.equal(pageContentTag('/a'), 'page-content:/a')
    assert.notEqual(pageContentTag('/a'), pageContentTag('/b'))
  })

  test('no row: the code version, revision 0', () => {
    const state = buildEditorState(DANCE_STUDIO_SOFTWARE, null, [])
    assert.deepEqual(state, { path: PATH, code: DANCE_STUDIO_SOFTWARE, published: null, draft: null, draftSavedAt: null, publishedAt: null, revision: 0, versions: [] })
  })

  test('a row with both versions, dates as ISO strings', () => {
    const published = { ...page(), h1: 'Published headline' }
    const draft = { ...page(), h1: '' }
    const state = buildEditorState(DANCE_STUDIO_SOFTWARE, row({ published: json(published), publishedAt: T1, draft: json(draft), draftSavedAt: T2 }), [{ id: 'v1', createdAt: T1, note: 'First' }])
    assert.equal(state.published?.h1, 'Published headline')
    assert.equal(state.draft?.h1, '')
    assert.equal(state.publishedAt, '2026-12-01T10:00:00.000Z')
    assert.equal(state.draftSavedAt, '2026-12-02T11:00:00.000Z')
    assert.equal(state.revision, 3)
    assert.deepEqual(state.versions, [{ id: 'v1', createdAt: '2026-12-01T10:00:00.000Z', note: 'First' }])
  })

  test('stored content that no longer passes is dropped, so visitors see the code version', () => {
    const state = buildEditorState(DANCE_STUDIO_SOFTWARE, row({ published: json({ ...page(), h1: '' }), publishedAt: T1 }), [])
    assert.equal(state.published, null)
    assert.equal(state.publishedAt, null)
    const otherPage = buildEditorState(DANCE_STUDIO_SOFTWARE, row({ published: json({ ...page(), path: '/wix-booking-alternative' }), publishedAt: T1 }), [])
    assert.equal(otherPage.published, null)
    const notAnObject = buildEditorState(DANCE_STUDIO_SOFTWARE, row({ draft: 'hello', draftSavedAt: T1 }), [])
    assert.equal(notAnObject.draft, null)
  })

  test('pageListRow status', () => {
    assert.deepEqual(pageListRow(DANCE_STUDIO_SOFTWARE, null), { path: PATH, crumb: DANCE_STUDIO_SOFTWARE.crumb, title: DANCE_STUDIO_SOFTWARE.title, status: 'code', publishedAt: null, draftSavedAt: null })
    const published = pageListRow(DANCE_STUDIO_SOFTWARE, row({ published: json({ ...page(), title: 'New title' }), publishedAt: T1 }))
    assert.equal(published.status, 'published')
    assert.equal(published.title, 'New title')
    assert.equal(pageListRow(DANCE_STUDIO_SOFTWARE, row({ published: json(page()), publishedAt: T1, draft: json(page()), draftSavedAt: T2 })).status, 'draft')
    assert.equal(pageListRow(DANCE_STUDIO_SOFTWARE, row()).status, 'code')
  })

  test('cleanNote', () => {
    assert.equal(cleanNote('  New pricing  '), 'New pricing')
    assert.equal(cleanNote('   '), null)
    assert.equal(cleanNote(undefined), null)
    assert.equal(cleanNote('x'.repeat(500))?.length, NOTE_MAX)
  })

  test('cleanNote cuts by code point, so an emoji at the cut stays whole', () => {
    const note = cleanNote(`${'x'.repeat(NOTE_MAX - 1)}\u{1F600}tail`)
    assert.equal(note, `${'x'.repeat(NOTE_MAX - 1)}\u{1F600}`)
    assert.equal(Array.from(note ?? '').length, NOTE_MAX)
    assert.ok(note?.isWellFormed())
    assert.equal(Array.from(cleanNote('\u{1F600}'.repeat(300)) ?? '').length, NOTE_MAX)
  })

  test('isRevision', () => {
    for (const value of [0, 1, 99]) assert.equal(isRevision(value), true)
    for (const value of [-1, 1.5, Number.NaN, Infinity, '1', null, undefined]) assert.equal(isRevision(value), false)
  })
})
