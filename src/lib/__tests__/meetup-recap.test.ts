import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { buildRecapHostView, buildRecapView, nextPublicConfirmedAt, orderPositions, sniffImage, type RecapItemRow, type RecapRow } from '@/lib/services/meetup-recap'

const T = new Date('2026-12-03T00:00:00Z')

function item(id: string, over: Partial<RecapItemRow> = {}): RecapItemRow {
  return {
    id,
    kind: 'demo',
    memberId: 'm-sid',
    title: `Item ${id}`,
    body: null,
    links: [{ label: 'Site', url: 'https://example.com' }, { label: 'Bad', url: 'javascript:alert(1)' }],
    minutes: 7,
    imagePath: `recaps/r1/${id}-abc.png`,
    imageWidth: 800,
    imageHeight: 1200,
    caption: null,
    membersOnly: false,
    imageMembersOnly: false,
    heldBack: false,
    closeCall: false,
    checkedAt: T,
    position: 0,
    member: { name: 'Sid', handle: 'sid', removedAt: null },
    ...over,
  }
}

const row: RecapRow = {
  id: 'r1',
  pollId: 'p1',
  summary: 'What happened.',
  attendees: [
    { memberId: 'm-sid', name: 'Siddh' },
    { name: 'Juno', note: 'Took notes' },
    { memberId: 'm-fay', name: 'Fay' },
    { memberId: 'm-row-gone', name: 'Stored Name' },
    { bogus: true },
    'junk',
  ],
  visibility: 'public',
  publishedAt: T,
  publicConfirmedAt: T,
  poll: { slug: 'claude-and-such-1a2b3c', title: 'Claude and Such', groupId: 'g1', startsAt: T, endsAt: T },
  items: [
    item('demo'),
    item('cost', { kind: 'cost' }),
    item('members-only', { kind: 'decision', membersOnly: true }),
    item('image-members-only', { imageMembersOnly: true }),
    item('held', { kind: 'cost', heldBack: true, member: { name: 'Andrew', handle: 'andrew', removedAt: null } }),
    item('held-demo', { heldBack: true, checkedAt: null, member: { name: 'Jason', handle: 'jason', removedAt: null } }),
    item('unchecked', { checkedAt: null }),
    item('no-image', { imagePath: null }),
    item('gone', { member: { name: 'Former', handle: 'former', removedAt: T } }),
  ],
}

// Siddh was renamed Sid after the recap was saved. Fay was renamed and then removed. m-row-gone has no row.
const ctx = {
  order: 1,
  members: new Map([
    ['m-sid', { name: 'Sid', handle: 'sid' }],
    ['m-fay', { name: 'Fay Renamed', handle: null }],
  ]),
}

describe('buildRecapView', () => {
  test('members see every ticked item that is not held back', () => {
    const view = buildRecapView(row, 'full', ctx)
    assert.deepEqual(view.items.map(i => i.id), ['demo', 'cost', 'members-only', 'image-members-only', 'no-image', 'gone'])
    assert.equal(view.items.find(i => i.id === 'image-members-only')?.hasImage, true)
    assert.equal(view.items.find(i => i.id === 'no-image')?.hasImage, false)
    assert.deepEqual(view.items[0].member, { name: 'Sid', handle: 'sid' })
    assert.deepEqual(view.items.find(i => i.id === 'gone')?.member, { name: 'Former', handle: null })
    assert.ok(!('heldBackNames' in view))
    assert.ok(!JSON.stringify(view).includes('Andrew'))
    assert.deepEqual(view.attendees, [
      { name: 'Sid', handle: 'sid', note: null },
      { name: 'Juno', handle: null, note: 'Took notes' },
      { name: 'Fay Renamed', handle: null, note: null },
      { name: 'Stored Name', handle: null, note: null },
    ])
    assert.equal(view.order, 1)
    assert.equal(view.startsAt, T.toISOString())
  })

  test('the public version drops costs, members only items and screenshots, held back and unticked items, and every handle', () => {
    const view = buildRecapView(row, 'public', ctx)
    assert.deepEqual(view.items.map(i => i.id), ['demo', 'image-members-only', 'no-image', 'gone'])
    const shot = view.items.find(i => i.id === 'image-members-only')
    assert.equal(shot?.hasImage, false)
    assert.equal(shot?.imageWidth, null)
    assert.ok(view.items.every(i => i.member === null || i.member.handle === null))
    assert.ok(view.attendees.every(a => a.handle === null))
    assert.deepEqual(view.attendees.map(a => a.name), ['Sid', 'Juno', 'Fay Renamed', 'Stored Name'])
    assert.ok(!JSON.stringify(view).includes('Andrew'))
    assert.ok(!JSON.stringify(view).includes('Jason'))
  })

  test('M14: a renamed member shows under the new name in every view, a removed one by plain name, a guest by the stored name', () => {
    for (const view of [buildRecapView(row, 'full', ctx), buildRecapView(row, 'public', ctx), buildRecapHostView(row, ctx)]) {
      assert.deepEqual(view.attendees.map(a => a.name), ['Sid', 'Juno', 'Fay Renamed', 'Stored Name'])
      assert.ok(!JSON.stringify(view.attendees).includes('Siddh'))
      assert.equal(view.attendees[2].handle, null)
    }
  })

  test('links keep only http and https', () => {
    const view = buildRecapView(row, 'full', ctx)
    assert.deepEqual(view.items[0].links, [{ label: 'Site', url: 'https://example.com' }])
  })

  test('the host view has everything, with counts', () => {
    const view = buildRecapHostView(row, ctx)
    assert.equal(view.items.length, row.items.length)
    // The held back item waits for its tick until it is released, so only one blocks publishing.
    assert.equal(view.uncheckedCount, 1)
    assert.equal(view.heldBackCount, 2)
    assert.equal(view.items.find(i => i.id === 'held')?.heldBack, true)
    assert.equal(view.items.find(i => i.id === 'unchecked')?.checked, false)
    assert.equal(view.items[0].memberId, 'm-sid')
    assert.deepEqual(view.attendees[0], { memberId: 'm-sid', name: 'Sid', handle: 'sid', note: null })
    assert.deepEqual(view.attendees[2], { memberId: 'm-fay', name: 'Fay Renamed', handle: null, note: null })
    assert.deepEqual(view.attendees[3], { memberId: 'm-row-gone', name: 'Stored Name', handle: null, note: null })
  })
})

describe('public confirmation', () => {
  const now = new Date('2026-12-04T00:00:00Z')
  test('members clears it', () => assert.deepEqual(nextPublicConfirmedAt('members', true, T, now), { ok: true, value: null }))
  test('public with the box sets it now', () => assert.deepEqual(nextPublicConfirmedAt('public', true, null, now), { ok: true, value: now }))
  test('public keeps a stored one', () => assert.deepEqual(nextPublicConfirmedAt('public', false, T, now), { ok: true, value: T }))
  test('public with neither is refused', () => assert.deepEqual(nextPublicConfirmedAt('public', false, null, now), { ok: false }))
})

describe('orderPositions', () => {
  test('requested first, then the rest in order, strangers dropped, duplicates once', () => {
    assert.deepEqual(orderPositions(['a', 'b', 'c', 'd'], ['c', 'x', 'a', 'c']), ['c', 'a', 'b', 'd'])
    assert.deepEqual(orderPositions(['a', 'b'], []), ['a', 'b'])
  })
})

describe('sniffImage', () => {
  function png(width: number, height: number): Uint8Array {
    const b = new Uint8Array(33)
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
    new DataView(b.buffer).setUint32(16, width)
    new DataView(b.buffer).setUint32(20, height)
    return b
  }
  function jpeg(width: number, height: number): Uint8Array {
    const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]
    const sof0 = [0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    return new Uint8Array([0xff, 0xd8, ...app0, ...sof0, 0xff, 0xd9])
  }
  function riff(chunk: string, body: number[]): Uint8Array {
    const b = new Uint8Array(40)
    b.set([...'RIFF'].map(c => c.charCodeAt(0)), 0)
    b.set([...'WEBP'].map(c => c.charCodeAt(0)), 8)
    b.set([...chunk].map(c => c.charCodeAt(0)), 12)
    b.set(body, 20)
    return b
  }

  test('PNG', () => assert.deepEqual(sniffImage(png(1440, 900)), { contentType: 'image/png', ext: 'png', width: 1440, height: 900 }))
  test('JPEG', () => assert.deepEqual(sniffImage(jpeg(640, 1136)), { contentType: 'image/jpeg', ext: 'jpg', width: 640, height: 1136 }))
  test('WebP lossy', () => {
    const b = riff('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 1280 & 0xff, 1280 >> 8, 720 & 0xff, 720 >> 8])
    assert.deepEqual(sniffImage(b), { contentType: 'image/webp', ext: 'webp', width: 1280, height: 720 })
  })
  test('WebP lossless', () => {
    const w = 300 - 1
    const h = 200 - 1
    const b = riff('VP8L', [0x2f, w & 0xff, ((w >> 8) & 0x3f) | ((h & 0x3) << 6), (h >> 2) & 0xff, (h >> 10) & 0x0f])
    assert.deepEqual(sniffImage(b), { contentType: 'image/webp', ext: 'webp', width: 300, height: 200 })
  })
  test('WebP extended', () => {
    // Flags and three reserved bytes, then the canvas width and height less one, 24 bits each.
    const b = riff('VP8X', [0, 0, 0, 0, (1000 - 1) & 0xff, (1000 - 1) >> 8, 0, (500 - 1) & 0xff, (500 - 1) >> 8, 0])
    assert.deepEqual(sniffImage(b), { contentType: 'image/webp', ext: 'webp', width: 1000, height: 500 })
  })
  test('refuses SVG, GIF, HTML, empty, truncated and zero sized files', () => {
    const text = (s: string) => new TextEncoder().encode(s)
    assert.equal(sniffImage(text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), null)
    assert.equal(sniffImage(text('GIF89a\x01\x00\x01\x00')), null)
    assert.equal(sniffImage(text('<!doctype html><html></html>')), null)
    assert.equal(sniffImage(new Uint8Array()), null)
    assert.equal(sniffImage(png(100, 100).subarray(0, 20)), null)
    assert.equal(sniffImage(jpeg(100, 100).subarray(0, 24)), null)
    assert.equal(sniffImage(png(0, 100)), null)
    assert.equal(sniffImage(png(100, 50_000)), null)
  })
})
