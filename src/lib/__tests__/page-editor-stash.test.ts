import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { DANCE_STUDIO_SOFTWARE } from '@/components/landing/content/dance-studio-software'
import type { LandingContent } from '@/components/landing/types'
import { sameContent } from '@/components/page-editor/ops'
import { chooseStash, ownSending, pickStashOffer, type StashEntry } from '@/components/page-editor/stash'

const opened: LandingContent = structuredClone(DANCE_STUDIO_SOFTWARE)
const edited: LandingContent = { ...structuredClone(DANCE_STUDIO_SOFTWARE), h1: 'A headline typed while signed out' }
const page = { path: opened.path, draftSavedAt: '2026-12-09T10:00:00.000Z', publishedAt: null }
const stash = (over: Record<string, unknown> = {}) => ({ path: opened.path, revision: 4, savedAt: '2026-12-09T10:05:00.000Z', content: edited, ...over })

describe('comparing content', () => {
  test('ignores key order, as content read back from the database has its own', () => {
    const reordered = JSON.parse(JSON.stringify(opened, Object.keys(opened).reverse()))
    assert.equal(sameContent(opened, { ...reordered, ...opened }), true)
    const sections = opened.before.map(s => Object.fromEntries(Object.entries(s).reverse()))
    assert.equal(sameContent(opened, { ...opened, before: sections }), true)
  })
  test('sees a change anywhere, and treats an undefined key as absent', () => {
    assert.equal(sameContent(opened, edited), false)
    assert.equal(sameContent(opened, { ...opened, before: [...opened.before].reverse() }), false)
    assert.equal(sameContent({ heading: 'x' }, { heading: 'x', more: undefined }), true)
    assert.equal(sameContent({ a: [1, 2] }, { a: [1, 2, 3] }), false)
    assert.equal(sameContent(null, {}), false)
  })
})

describe('offering unsaved changes kept in the browser', () => {
  test('a newer copy that differs is offered, checked and trimmed by the draft rules', () => {
    const offer = pickStashOffer(stash({ content: { ...edited, h1: '  padded  ' } }), page, opened)
    assert.ok(offer)
    assert.equal(offer.content.h1, 'padded')
    assert.equal(offer.savedAt, '2026-12-09T10:05:00.000Z')
    assert.equal(offer.revision, 4)
  })
  test('a copy no newer than the server draft, or the last publish, is not offered', () => {
    assert.equal(pickStashOffer(stash({ savedAt: '2026-12-09T09:59:00.000Z' }), page, opened), null)
    assert.equal(pickStashOffer(stash({ savedAt: page.draftSavedAt }), page, opened), null)
    assert.equal(pickStashOffer(stash(), { ...page, draftSavedAt: null, publishedAt: '2026-12-09T11:00:00.000Z' }, opened), null)
    assert.ok(pickStashOffer(stash(), { ...page, draftSavedAt: null }, opened), 'nothing saved on the server yet')
  })
  test('a copy the same as what the editor opened with is not offered', () => {
    assert.equal(pickStashOffer(stash({ content: structuredClone(opened) }), page, opened), null)
  })
  test('a copy for another page, broken, or failing the draft rules is not offered', () => {
    assert.equal(pickStashOffer(stash({ path: '/another-page' }), page, opened), null)
    assert.equal(pickStashOffer(stash({ savedAt: 'not a date' }), page, opened), null)
    assert.equal(pickStashOffer(stash({ revision: '4' }), page, opened), null)
    assert.equal(pickStashOffer(null, page, opened), null)
    assert.equal(pickStashOffer('a string', page, opened), null)
    assert.equal(pickStashOffer(stash({ content: { ...edited, lead: '[click](javascript:alert(1))' } }), page, opened), null, 'an unsafe link')
    assert.equal(pickStashOffer(stash({ content: { ...edited, path: '/another-page' } }), page, opened), null, 'content claiming another address')
    assert.equal(pickStashOffer(stash({ content: { h1: 'only a headline' } }), page, opened), null, 'not a whole page')
  })
})

describe('whose kept copy it is', () => {
  const me = 'tab-me'
  const other = 'tab-other'
  const closed = 'tab-closed'
  const open = new Set([me, other])
  const entry = (tab: string | null, over: Record<string, unknown> = {}): StashEntry => ({
    key: tab ? `page-editor:unsaved:${opened.path}:${tab}` : `page-editor:unsaved:${opened.path}`,
    record: { ...stash(over), ...(tab ? { tab } : {}) },
  })

  test("another open tab's copy is never offered, cleared or touched, however new", () => {
    const choice = chooseStash([entry(other, { savedAt: '2026-12-09T12:00:00.000Z' })], page, opened, me, open)
    assert.equal(choice.offer, null)
    assert.deepEqual(choice.claimable, [])
    assert.deepEqual(choice.stale, [], 'it is that tab\'s work in progress')
  })

  test("this tab's own copy is offered: a reload, or signing out and in again in the same tab", () => {
    const choice = chooseStash([entry(me)], page, opened, me, open)
    assert.ok(choice.offer)
    assert.deepEqual(choice.claimable, [`page-editor:unsaved:${opened.path}:${me}`])
  })

  test('a closed tab\'s copy is offered, and so is an old copy with no tab on it', () => {
    assert.ok(chooseStash([entry(closed)], page, opened, me, open).offer)
    assert.ok(chooseStash([entry(null)], page, opened, me, open).offer)
  })

  test('the newest worth offering wins; copies not worth offering are stale, but never an open tab\'s', () => {
    const choice = chooseStash(
      [
        entry(closed, { savedAt: '2026-12-09T10:06:00.000Z', content: { ...edited, h1: 'closed tab, newer' } }),
        entry(me, { savedAt: '2026-12-09T10:05:00.000Z' }),
        entry(other, { savedAt: '2026-12-09T11:00:00.000Z', content: { ...edited, h1: 'open tab, newest' } }),
        entry('tab-gone', { savedAt: '2026-12-09T09:00:00.000Z' }),
      ],
      page,
      opened,
      me,
      open,
    )
    assert.equal(choice.offer?.content.h1, 'closed tab, newer')
    assert.equal(choice.claimable.length, 2)
    assert.deepEqual(choice.stale, [`page-editor:unsaved:${opened.path}:tab-gone`], 'older than the server draft')
  })
})

describe('an unanswered save belongs only to the tab that sent it', () => {
  const record = { tab: 'tab-me', revision: 7, content: edited }
  test('read back by the same tab after a reload', () => {
    assert.equal(ownSending(record, opened.path, 'tab-me')?.revision, 7)
  })
  test('ignored by any other tab, a duplicated tab included', () => {
    assert.equal(ownSending(record, opened.path, 'tab-duplicate'), null)
    assert.equal(ownSending({ revision: 7, content: edited }, opened.path, 'tab-me'), null, 'no tab on it')
  })
  test('ignored when broken or failing the draft rules', () => {
    assert.equal(ownSending({ ...record, revision: '7' }, opened.path, 'tab-me'), null)
    assert.equal(ownSending({ ...record, content: { h1: 'x' } }, opened.path, 'tab-me'), null)
    assert.equal(ownSending(null, opened.path, 'tab-me'), null)
  })
})
