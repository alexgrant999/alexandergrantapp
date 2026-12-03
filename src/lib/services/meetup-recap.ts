import crypto from 'node:crypto'
import { del, get, issueSignedToken, presignUrl, put } from '@vercel/blob'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { canLoadRecapImage, canReadRecap, canSeeRecapImage, canSeeRecapItem, type Viewer } from '@/lib/meetup-permissions'
import { MeetupInputError, parseLinks, requireId, type Link } from '@/lib/services/meetup-hub'
import type { Defer } from '@/lib/services/booking'
import { RECAP_IMAGE_MAX_BYTES, type RecapInput, type RecapItemInput } from '@/lib/validators/meetup-hub'

/**
 * Session recaps: the page members read, the public version, the host editor's view and
 * writes, and the screenshots kept in Vercel Blob. The filtering for each reader happens
 * here, in buildRecapView, so a page cannot leak a hidden item by mistake.
 *
 * Server only. Screenshots need BLOB_READ_WRITE_TOKEN. Without it every upload, replace or
 * delete of a screenshot refuses with a message for the host, the image route answers 404,
 * and everything else works.
 */

export type RecapItemMember = { name: string; handle: string | null }

export type RecapItemView = {
  id: string
  kind: string
  title: string
  body: string | null
  links: Link[]
  minutes: number | null
  hasImage: boolean
  imageWidth: number | null
  imageHeight: number | null
  caption: string | null
  position: number
  /** handle is null on the public version and for anyone no longer in the group. */
  member: RecapItemMember | null
}

export type RecapAttendeeView = { name: string; handle: string | null; note: string | null }

export type RecapView = {
  id: string
  pollId: string
  groupId: string | null
  slug: string
  title: string
  /** 1 for the group's first session, by when each poll was made. */
  order: number
  /** The chosen time, ISO, or null when none was chosen. */
  startsAt: string | null
  endsAt: string | null
  summary: string
  attendees: RecapAttendeeView[]
  visibility: string
  publishedAt: string | null
  items: RecapItemView[]
}

export type RecapHostItemView = RecapItemView & {
  memberId: string | null
  closeCall: boolean
  checked: boolean
  membersOnly: boolean
  imageMembersOnly: boolean
  heldBack: boolean
}

export type RecapHostView = Omit<RecapView, 'items' | 'attendees'> & {
  publicConfirmedAt: string | null
  /** Unticked items that are not held back: the ones that stop publishing. */
  uncheckedCount: number
  heldBackCount: number
  attendees: (RecapAttendeeView & { memberId: string | null })[]
  items: RecapHostItemView[]
}

export type RecapListEntry = {
  id: string
  pollId: string
  slug: string
  title: string
  order: number
  visibility: string
  publishedAt: string
  startsAt: string | null
}

// Loading

const ITEM_SELECT = {
  id: true,
  kind: true,
  memberId: true,
  title: true,
  body: true,
  links: true,
  minutes: true,
  imagePath: true,
  imageWidth: true,
  imageHeight: true,
  caption: true,
  membersOnly: true,
  imageMembersOnly: true,
  heldBack: true,
  closeCall: true,
  checkedAt: true,
  position: true,
  member: { select: { name: true, handle: true, removedAt: true } },
} as const satisfies Prisma.MeetupRecapItemSelect

const RECAP_SELECT = {
  id: true,
  pollId: true,
  summary: true,
  attendees: true,
  visibility: true,
  publishedAt: true,
  publicConfirmedAt: true,
  poll: { select: { slug: true, title: true, groupId: true, createdAt: true, chosenOptionId: true, options: { select: { id: true, startsAt: true, endsAt: true } } } },
  items: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: ITEM_SELECT },
} as const satisfies Prisma.MeetupRecapSelect

type RecapRowFull = Prisma.MeetupRecapGetPayload<{ select: typeof RECAP_SELECT }>
export type RecapItemRow = Prisma.MeetupRecapItemGetPayload<{ select: typeof ITEM_SELECT }>

/** What buildRecapView needs, without the query's shape around it, so it can be tested with plain objects. */
export type RecapRow = {
  id: string
  pollId: string
  summary: string
  attendees: Prisma.JsonValue
  visibility: string
  publishedAt: Date | null
  publicConfirmedAt: Date | null
  poll: { slug: string; title: string; groupId: string | null; startsAt: Date | null; endsAt: Date | null }
  items: RecapItemRow[]
}

type AttendeeRow = { memberId: string | null; name: string; note: string | null }

function parseAttendees(value: Prisma.JsonValue): AttendeeRow[] {
  if (!Array.isArray(value)) return []
  const out: AttendeeRow[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const { memberId, name, note } = entry as Record<string, unknown>
    if (typeof name !== 'string' || !name.trim()) continue
    out.push({ memberId: typeof memberId === 'string' && memberId ? memberId : null, name, note: typeof note === 'string' && note ? note : null })
  }
  return out
}

function toRow(recap: RecapRowFull): RecapRow {
  const chosen = recap.poll.options.find(o => o.id === recap.poll.chosenOptionId)
  return {
    ...recap,
    poll: { slug: recap.poll.slug, title: recap.poll.title, groupId: recap.poll.groupId, startsAt: chosen?.startsAt ?? null, endsAt: chosen?.endsAt ?? null },
  }
}

/** 1 based, counting the group's polls by when each was made. */
async function sessionOrder(groupId: string | null, createdAt: Date): Promise<number> {
  if (!groupId) return 1
  return (await prisma.groupPoll.count({ where: { groupId, createdAt: { lt: createdAt } } })) + 1
}

/** The live name of each attendee who has a member row in the group, and their handle while they are not removed. */
export type AttendeeMembers = Map<string, { name: string; handle: string | null }>

async function attendeeMembers(groupId: string | null, attendees: Prisma.JsonValue): Promise<AttendeeMembers> {
  const ids = [...new Set(parseAttendees(attendees).map(a => a.memberId).filter((id): id is string => !!id))]
  if (!groupId || ids.length === 0) return new Map()
  const rows = await prisma.meetupMember.findMany({ where: { id: { in: ids }, groupId }, select: { id: true, name: true, handle: true, removedAt: true } })
  return new Map(rows.map(r => [r.id, { name: r.name, handle: r.removedAt ? null : r.handle }]))
}

/** A renamed member shows under the new name. Guests, and anyone whose row is gone, keep the name stored in the recap. */
function attendeeView(a: AttendeeRow, members: AttendeeMembers, showHandle: boolean): RecapAttendeeView {
  const member = a.memberId ? members.get(a.memberId) : undefined
  return { name: member?.name ?? a.name, handle: showHandle ? (member?.handle ?? null) : null, note: a.note }
}

function itemMember(item: RecapItemRow, showHandle: boolean): RecapItemMember | null {
  if (!item.member) return null
  return { name: item.member.name, handle: showHandle && !item.member.removedAt ? item.member.handle : null }
}

function itemView(item: RecapItemRow, hasImage: boolean, showHandle: boolean): RecapItemView {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    body: item.body,
    links: parseLinks(item.links, 3),
    minutes: item.minutes,
    hasImage,
    imageWidth: hasImage ? item.imageWidth : null,
    imageHeight: hasImage ? item.imageHeight : null,
    caption: item.caption,
    position: item.position,
    member: itemMember(item, showHandle),
  }
}

/**
 * The recap as one reader sees it. `public` drops cost, members only, held back and unticked
 * items, members only screenshots and every handle. `full` drops held back and unticked items.
 * Nothing about a held back item reaches any reader, not a name and not a count.
 */
export function buildRecapView(row: RecapRow, access: 'full' | 'public', ctx: { order: number; members: AttendeeMembers }): RecapView {
  const full = access === 'full'
  const items = row.items
    .filter(item => canSeeRecapItem(access, item))
    .map(item => itemView(item, !!item.imagePath && canSeeRecapImage(access, item), full))

  return {
    id: row.id,
    pollId: row.pollId,
    groupId: row.poll.groupId,
    slug: row.poll.slug,
    title: row.poll.title,
    order: ctx.order,
    startsAt: row.poll.startsAt?.toISOString() ?? null,
    endsAt: row.poll.endsAt?.toISOString() ?? null,
    summary: row.summary,
    attendees: parseAttendees(row.attendees).map(a => attendeeView(a, ctx.members, full)),
    visibility: row.visibility,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    items,
  }
}

/** Everything, for the editor. */
export function buildRecapHostView(row: RecapRow, ctx: { order: number; members: AttendeeMembers }): RecapHostView {
  return {
    id: row.id,
    pollId: row.pollId,
    groupId: row.poll.groupId,
    slug: row.poll.slug,
    title: row.poll.title,
    order: ctx.order,
    startsAt: row.poll.startsAt?.toISOString() ?? null,
    endsAt: row.poll.endsAt?.toISOString() ?? null,
    summary: row.summary,
    attendees: parseAttendees(row.attendees).map(a => ({ memberId: a.memberId, ...attendeeView(a, ctx.members, true) })),
    visibility: row.visibility,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    publicConfirmedAt: row.publicConfirmedAt?.toISOString() ?? null,
    uncheckedCount: row.items.filter(i => i.checkedAt === null && !i.heldBack).length,
    heldBackCount: row.items.filter(i => i.heldBack).length,
    items: row.items.map(item => ({
      ...itemView(item, !!item.imagePath, true),
      memberId: item.memberId,
      closeCall: item.closeCall,
      checked: item.checkedAt !== null,
      membersOnly: item.membersOnly,
      imageMembersOnly: item.imageMembersOnly,
      heldBack: item.heldBack,
    })),
  }
}

/**
 * `exists` is true when a published recap is there but this reader cannot open it
 * ("This recap is for members"). A draft or no recap at all reads as not published.
 */
export async function getRecapForViewer(
  slug: string,
  viewer: Viewer,
): Promise<{ access: 'full' | 'public'; recap: RecapView } | { access: 'none'; exists: boolean }> {
  const poll = await prisma.groupPoll.findUnique({
    where: { slug },
    select: { groupId: true, recap: { select: { id: true, visibility: true, publishedAt: true, publicConfirmedAt: true } } },
  })
  if (!poll?.recap) return { access: 'none', exists: false }
  const access = canReadRecap(viewer, { groupId: poll.groupId, ...poll.recap })
  if (access === 'none') return { access: 'none', exists: poll.recap.publishedAt !== null }

  const recap = await prisma.meetupRecap.findUnique({ where: { id: poll.recap.id }, select: RECAP_SELECT })
  if (!recap) return { access: 'none', exists: false }
  const [order, members] = await Promise.all([sessionOrder(recap.poll.groupId, recap.poll.createdAt), attendeeMembers(recap.poll.groupId, recap.attendees)])
  return { access, recap: buildRecapView(toRow(recap), access, { order, members }) }
}

/** Null when the session has no recap yet. Call only behind the dashboard session. */
export async function getRecapForHost(pollId: string): Promise<RecapHostView | null> {
  const recap = await prisma.meetupRecap.findUnique({ where: { pollId }, select: RECAP_SELECT })
  if (!recap) return null
  const [order, members] = await Promise.all([sessionOrder(recap.poll.groupId, recap.poll.createdAt), attendeeMembers(recap.poll.groupId, recap.attendees)])
  return buildRecapHostView(toRow(recap), { order, members })
}

/** Published recaps of the group this viewer can open, newest session first. Visitors get the public ones. */
export async function listRecaps(groupId: string, viewer: Viewer): Promise<RecapListEntry[]> {
  requireId(groupId)
  const [polls, recaps] = await Promise.all([
    prisma.groupPoll.findMany({ where: { groupId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true } }),
    prisma.meetupRecap.findMany({
      where: { publishedAt: { not: null }, poll: { groupId } },
      select: {
        id: true,
        pollId: true,
        visibility: true,
        publishedAt: true,
        publicConfirmedAt: true,
        poll: { select: { slug: true, title: true, chosenOptionId: true, options: { select: { id: true, startsAt: true } } } },
      },
    }),
  ])
  const order = new Map(polls.map((p, i) => [p.id, i + 1]))
  return recaps
    .filter(r => canReadRecap(viewer, { groupId, visibility: r.visibility, publishedAt: r.publishedAt, publicConfirmedAt: r.publicConfirmedAt }) !== 'none')
    .map(r => ({
      id: r.id,
      pollId: r.pollId,
      slug: r.poll.slug,
      title: r.poll.title,
      order: order.get(r.pollId) ?? 1,
      visibility: r.visibility,
      publishedAt: (r.publishedAt as Date).toISOString(),
      startsAt: r.poll.options.find(o => o.id === r.poll.chosenOptionId)?.startsAt.toISOString() ?? null,
    }))
    .sort((a, b) => b.order - a.order)
}

// Writes, host only

/**
 * The stored confirmation after a save. Public needs the box ticked in this save or a
 * confirmation already stored. Going back to members clears it, so switching to public
 * again asks again.
 */
export function nextPublicConfirmedAt(
  visibility: 'members' | 'public',
  publicConfirmed: boolean,
  existing: Date | null,
  now: Date,
): { ok: true; value: Date | null } | { ok: false } {
  if (visibility === 'members') return { ok: true, value: null }
  if (publicConfirmed) return { ok: true, value: now }
  if (existing) return { ok: true, value: existing }
  return { ok: false }
}

export async function saveRecap(input: RecapInput): Promise<{ id: string }> {
  const poll = await prisma.groupPoll.findUnique({ where: { id: input.pollId }, select: { id: true, groupId: true, recap: { select: { publicConfirmedAt: true } } } })
  if (!poll) throw new MeetupInputError('That session no longer exists.')

  const confirmed = nextPublicConfirmedAt(input.visibility, input.publicConfirmed, poll.recap?.publicConfirmedAt ?? null, new Date())
  if (!confirmed.ok) throw new MeetupInputError('Tick that everyone shown in it has agreed before sharing it with anyone who has the link.')

  // An attendee can point at a member of this session's group only. Anyone else keeps their name, without the link to a member.
  const wanted = [...new Set(input.attendees.map(a => a.memberId).filter((id): id is string => !!id))]
  const inGroup = poll.groupId && wanted.length
    ? new Set((await prisma.meetupMember.findMany({ where: { id: { in: wanted }, groupId: poll.groupId }, select: { id: true } })).map(m => m.id))
    : new Set<string>()
  const attendees = input.attendees.map(a => ({
    ...(a.memberId && inGroup.has(a.memberId) ? { memberId: a.memberId } : {}),
    name: a.name,
    ...(a.note ? { note: a.note } : {}),
  }))

  const data = { summary: input.summary, attendees, visibility: input.visibility, publicConfirmedAt: confirmed.value }
  return prisma.meetupRecap.upsert({ where: { pollId: poll.id }, create: { pollId: poll.id, ...data }, update: data, select: { id: true } })
}

/** Creates or updates one item, bound to its recap. `checked` sets the tick when it was empty and clears it when false. */
export async function saveRecapItem(input: RecapItemInput): Promise<{ id: string }> {
  requireId(input.recapId)
  const recap = await prisma.meetupRecap.findUnique({ where: { id: input.recapId }, select: { id: true, poll: { select: { groupId: true } } } })
  if (!recap) throw new MeetupInputError('That recap no longer exists.')
  if (input.memberId) {
    const groupId = recap.poll.groupId
    const member = groupId ? await prisma.meetupMember.findFirst({ where: { id: input.memberId, groupId }, select: { id: true } }) : null
    if (!member) throw new MeetupInputError('That person is not a member of this group.')
  }

  const now = new Date()
  const data = {
    kind: input.kind,
    memberId: input.memberId,
    title: input.title,
    body: input.body,
    links: input.links,
    minutes: input.minutes,
    caption: input.caption,
    membersOnly: input.membersOnly,
    imageMembersOnly: input.imageMembersOnly,
    heldBack: input.heldBack,
  }

  if (input.id !== undefined) {
    requireId(input.id)
    const updated = await prisma.meetupRecapItem.updateMany({
      where: { id: input.id, recapId: recap.id },
      data: { ...data, ...(input.checked ? {} : { checkedAt: null }) },
    })
    if (updated.count !== 1) throw new MeetupInputError('That item is not part of this recap.')
    if (input.checked) await prisma.meetupRecapItem.updateMany({ where: { id: input.id, checkedAt: null }, data: { checkedAt: now } })
    return { id: input.id }
  }

  const last = await prisma.meetupRecapItem.aggregate({ where: { recapId: recap.id }, _max: { position: true } })
  return prisma.meetupRecapItem.create({
    data: { recapId: recap.id, ...data, checkedAt: input.checked ? now : null, position: (last._max.position ?? -1) + 1 },
    select: { id: true },
  })
}

/** With `recapId`, an item from another recap is left alone. Its screenshot is deleted from storage too. */
export async function deleteRecapItem(itemId: string, recapId?: string): Promise<void> {
  requireId(itemId)
  if (recapId !== undefined) requireId(recapId)
  const item = await prisma.meetupRecapItem.findFirst({ where: { id: itemId, ...(recapId ? { recapId } : {}) }, select: { id: true, imagePath: true } })
  if (!item) return
  if (item.imagePath && !blobToken()) throw new MeetupInputError(STORAGE_OFF)
  await prisma.meetupRecapItem.deleteMany({ where: { id: item.id } })
  if (item.imagePath) await deleteBlob(item.imagePath)
}

/** The requested order first, then anything it left out in its current order. Ids from elsewhere are dropped. */
export function orderPositions(current: string[], requested: string[]): string[] {
  const known = new Set(current)
  const first = [...new Set(requested)].filter(id => known.has(id))
  const placed = new Set(first)
  return [...first, ...current.filter(id => !placed.has(id))]
}

export async function reorderRecapItems(recapId: string, orderedIds: string[]): Promise<void> {
  requireId(recapId)
  const items = await prisma.meetupRecapItem.findMany({ where: { recapId }, orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { id: true } })
  const ids = orderPositions(items.map(i => i.id), orderedIds)
  await prisma.$transaction(ids.map((id, position) => prisma.meetupRecapItem.updateMany({ where: { id, recapId }, data: { position } })))
}

/**
 * Publishing is one conditional update: it lands only while every item that is not held back
 * is ticked and, for a public recap, the confirmation is stored. A held back item needs no tick
 * while it is held. Once released it stays hidden from readers until it is ticked.
 * `announce` waits for the log (phase 2).
 */
export async function setRecapPublished(
  recapId: string,
  input: { published: boolean; announce?: boolean },
  _ctx: { defer?: Defer },
): Promise<{ ok: true } | { ok: false; error: 'unchecked' | 'not_confirmed' }> {
  requireId(recapId)
  if (!input.published) {
    const done = await prisma.meetupRecap.updateMany({ where: { id: recapId }, data: { publishedAt: null } })
    if (done.count !== 1) throw new MeetupInputError('That recap no longer exists.')
    return { ok: true }
  }

  const published = await prisma.meetupRecap.updateMany({
    where: {
      id: recapId,
      publishedAt: null,
      items: { none: { checkedAt: null, heldBack: false } },
      OR: [{ visibility: 'members' }, { visibility: 'public', publicConfirmedAt: { not: null } }],
    },
    data: { publishedAt: new Date() },
  })
  if (published.count === 1) return { ok: true }

  const recap = await prisma.meetupRecap.findUnique({
    where: { id: recapId },
    select: { publishedAt: true, visibility: true, publicConfirmedAt: true, _count: { select: { items: { where: { checkedAt: null, heldBack: false } } } } },
  })
  if (!recap) throw new MeetupInputError('That recap no longer exists.')
  if (recap._count.items > 0) return { ok: false, error: 'unchecked' }
  if (recap.visibility !== 'members' && !recap.publicConfirmedAt) return { ok: false, error: 'not_confirmed' }
  if (recap.publishedAt) return { ok: true }
  return { ok: false, error: 'unchecked' }
}

// Screenshots

export const STORAGE_OFF = 'Screenshot uploads are not set up yet. Add BLOB_READ_WRITE_TOKEN in Vercel and redeploy. The rest of the recap works without it.'

function blobToken(): string | null {
  return process.env.BLOB_READ_WRITE_TOKEN?.trim() || null
}

/** Private store by default. Set RECAP_BLOB_ACCESS=public only if the account has no private store: the random suffix keeps paths unguessable. */
function blobAccess(): 'private' | 'public' {
  return process.env.RECAP_BLOB_ACCESS === 'public' ? 'public' : 'private'
}

/** For the editor, so it can say uploads are off before a file is picked. */
export function recapImageStorageReady(): boolean {
  return blobToken() !== null
}

async function deleteBlob(pathname: string): Promise<void> {
  const token = blobToken()
  if (!token) {
    console.warn('[meetup-recap] BLOB_READ_WRITE_TOKEN not set, a screenshot was left in storage')
    return
  }
  try {
    await del(pathname, { token })
  } catch (err) {
    console.warn('[meetup-recap] deleting a screenshot failed', err instanceof Error ? err.message : 'unknown error')
  }
}

export type SniffedImage = { contentType: 'image/jpeg' | 'image/png' | 'image/webp'; ext: 'jpg' | 'png' | 'webp'; width: number; height: number }

const MAX_SIDE = 20_000

function u16be(b: Uint8Array, i: number): number {
  return (b[i] << 8) | b[i + 1]
}
function u32be(b: Uint8Array, i: number): number {
  return ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3])
}
function u24le(b: Uint8Array, i: number): number {
  return b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
}
function ascii(b: Uint8Array, i: number, n: number): string {
  return String.fromCharCode(...b.subarray(i, i + n))
}

function sized(contentType: SniffedImage['contentType'], ext: SniffedImage['ext'], width: number, height: number): SniffedImage | null {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE) return null
  return { contentType, ext, width, height }
}

/**
 * The type and size of a JPEG, PNG or WebP read from its own bytes. Null for anything else,
 * including SVG, so what the browser claims about a file never decides how it is served.
 */
export function sniffImage(b: Uint8Array): SniffedImage | null {
  if (b.length >= 24 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    if (ascii(b, 12, 4) !== 'IHDR') return null
    return sized('image/png', 'png', u32be(b, 16), u32be(b, 20))
  }

  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 3 < b.length) {
      if (b[i] !== 0xff) return null
      const marker = b[i + 1]
      if (marker === 0xff) {
        i += 1
        continue
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2
        continue
      }
      if (marker === 0xd9 || marker === 0xda) return null
      const length = u16be(b, i + 2)
      if (length < 2) return null
      const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
      if (isFrame) {
        if (i + 8 >= b.length) return null
        return sized('image/jpeg', 'jpg', u16be(b, i + 7), u16be(b, i + 5))
      }
      i += 2 + length
    }
    return null
  }

  if (b.length >= 30 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const chunk = ascii(b, 12, 4)
    if (chunk === 'VP8 ') {
      if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null
      return sized('image/webp', 'webp', (b[26] | (b[27] << 8)) & 0x3fff, (b[28] | (b[29] << 8)) & 0x3fff)
    }
    if (chunk === 'VP8L') {
      if (b[20] !== 0x2f) return null
      const width = 1 + (((b[22] & 0x3f) << 8) | b[21])
      const height = 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6))
      return sized('image/webp', 'webp', width, height)
    }
    if (chunk === 'VP8X') return sized('image/webp', 'webp', u24le(b, 24) + 1, u24le(b, 27) + 1)
  }
  return null
}

/**
 * Stores a screenshot the host has already cropped, named by item id with a random suffix,
 * then points the item at it with a compare and set so two uploads cannot both win. The old
 * file is deleted after the new one is in place. `contentType` from the browser is ignored.
 */
export async function attachRecapImage(itemId: string, file: { bytes: Uint8Array; contentType: string }): Promise<void> {
  requireId(itemId)
  const token = blobToken()
  if (!token) throw new MeetupInputError(STORAGE_OFF)
  if (file.bytes.byteLength === 0) throw new MeetupInputError('That file is empty.')
  if (file.bytes.byteLength > RECAP_IMAGE_MAX_BYTES) throw new MeetupInputError('Screenshots can be up to 2 MB. Save it smaller and try again.')
  const image = sniffImage(file.bytes)
  if (!image) throw new MeetupInputError('Upload a JPEG, PNG or WebP image.')

  const item = await prisma.meetupRecapItem.findUnique({ where: { id: itemId }, select: { id: true, recapId: true, imagePath: true } })
  if (!item) throw new MeetupInputError('That item no longer exists.')

  const pathname = `recaps/${item.recapId}/${item.id}-${crypto.randomBytes(6).toString('hex')}.${image.ext}`
  try {
    await put(pathname, Buffer.from(file.bytes), {
      access: blobAccess(),
      token,
      contentType: image.contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
      cacheControlMaxAge: 60,
    })
  } catch (err) {
    console.warn('[meetup-recap] storing a screenshot failed', err instanceof Error ? err.message : 'unknown error')
    throw new MeetupInputError('The screenshot did not upload. Please try again.')
  }

  const swapped = await prisma.meetupRecapItem.updateMany({
    where: { id: item.id, imagePath: item.imagePath },
    data: { imagePath: pathname, imageWidth: image.width, imageHeight: image.height },
  })
  if (swapped.count !== 1) {
    await deleteBlob(pathname)
    throw new MeetupInputError('That item changed while the screenshot uploaded. Please try again.')
  }
  if (item.imagePath) await deleteBlob(item.imagePath)
}

export async function removeRecapImage(itemId: string): Promise<void> {
  requireId(itemId)
  const item = await prisma.meetupRecapItem.findUnique({ where: { id: itemId }, select: { imagePath: true } })
  if (!item?.imagePath) return
  if (!blobToken()) throw new MeetupInputError(STORAGE_OFF)
  const cleared = await prisma.meetupRecapItem.updateMany({
    where: { id: itemId, imagePath: item.imagePath },
    data: { imagePath: null, imageWidth: null, imageHeight: null },
  })
  if (cleared.count === 1) await deleteBlob(item.imagePath)
}

/**
 * Deletes every screenshot of a session's recap from storage. Call it before deleting the poll,
 * which removes the recap rows by cascade and would leave their files behind. Throws, so the
 * poll is kept, when there are screenshots and storage is off or the delete fails.
 */
export async function deleteRecapBlobsForPoll(pollId: string): Promise<void> {
  requireId(pollId)
  const items = await prisma.meetupRecapItem.findMany({ where: { recap: { pollId }, imagePath: { not: null } }, select: { id: true, imagePath: true } })
  const paths = items.map(i => i.imagePath).filter((p): p is string => !!p)
  if (paths.length === 0) return
  const token = blobToken()
  if (!token) throw new MeetupInputError(STORAGE_OFF)
  try {
    await del(paths, { token })
  } catch (err) {
    console.warn('[meetup-recap] deleting screenshots for a poll failed', err instanceof Error ? err.message : 'unknown error')
    throw new MeetupInputError('The recap screenshots could not be deleted, so the session was kept. Please try again.')
  }
  await prisma.meetupRecapItem.updateMany({ where: { id: { in: items.map(i => i.id) } }, data: { imagePath: null, imageWidth: null, imageHeight: null } })
}

/**
 * The screenshot for the image route, or null for any refusal (the route answers 404).
 * The item must belong to the recap of the poll named by `slug`, and access is worked out
 * from that item's own recap. The host can load any screenshot, for the editor's preview.
 */
export async function readRecapImage(slug: string, itemId: string, viewer: Viewer): Promise<{ body: ReadableStream; contentType: string } | null> {
  const token = blobToken()
  if (!token) return null
  const item = await prisma.meetupRecapItem.findUnique({
    where: { id: itemId },
    select: {
      kind: true,
      membersOnly: true,
      imageMembersOnly: true,
      heldBack: true,
      checkedAt: true,
      imagePath: true,
      recap: { select: { visibility: true, publishedAt: true, publicConfirmedAt: true, poll: { select: { slug: true, groupId: true } } } },
    },
  })
  if (!item?.imagePath || item.recap.poll.slug !== slug) return null
  if (!canLoadRecapImage(viewer, { groupId: item.recap.poll.groupId, ...item.recap }, item)) return null
  try {
    const result = await get(item.imagePath, { access: blobAccess(), token })
    if (!result || result.statusCode !== 200) return null
    return { body: result.stream, contentType: result.blob.contentType }
  } catch (err) {
    console.warn('[meetup-recap] reading a screenshot failed', err instanceof Error ? err.message : 'unknown error')
    return null
  }
}

/** Where a demo's recording lives in the private store. One per demo, put there by the host. */
export function recapVideoPath(recapId: string, itemId: string): string {
  return `recaps/${recapId}/${itemId}-video.mp4`
}

const VIDEO_LINK_MS = 6 * 60 * 60 * 1000

/**
 * A short lived link to a demo's recording, for the host and for signed in members who can see
 * the item. Never for the public version. The player is sent to it by the video route, so the
 * file streams from storage and not through a function.
 */
export async function recapVideoUrl(slug: string, itemId: string, viewer: Viewer): Promise<string | null> {
  const token = blobToken()
  if (!token || blobAccess() !== 'private') return null
  const item = await prisma.meetupRecapItem.findUnique({
    where: { id: itemId },
    select: {
      id: true,
      recapId: true,
      kind: true,
      membersOnly: true,
      heldBack: true,
      checkedAt: true,
      recap: { select: { visibility: true, publishedAt: true, publicConfirmedAt: true, poll: { select: { slug: true, groupId: true } } } },
    },
  })
  if (!item || item.kind !== 'demo' || item.recap.poll.slug !== slug) return null
  if (!viewer.host) {
    if (canReadRecap(viewer, { groupId: item.recap.poll.groupId, ...item.recap }) !== 'full') return null
    if (!canSeeRecapItem('full', item)) return null
  }
  try {
    const pathname = recapVideoPath(item.recapId, item.id)
    const signed = await issueSignedToken({ pathname, operations: ['get'], validUntil: Date.now() + VIDEO_LINK_MS, token })
    const { presignedUrl } = await presignUrl(signed, { operation: 'get', pathname, access: 'private' })
    return presignedUrl
  } catch (err) {
    console.warn('[meetup-recap] signing a recording link failed', err instanceof Error ? err.message : 'unknown error')
    return null
  }
}

/** The recap's address once one is published, whether or not this viewer can open it yet. Never breaks the page asking. */
export async function publishedRecapHref(slug: string, viewer: Viewer): Promise<string | null> {
  try {
    const result = await getRecapForViewer(slug, viewer)
    return result.access !== 'none' || result.exists ? `/meet/${slug}/recap` : null
  } catch (err) {
    console.error('[meet] looking up the recap failed', err)
    return null
  }
}
