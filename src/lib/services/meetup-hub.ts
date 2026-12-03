import QRCode from 'qrcode'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { appUrl } from '@/lib/services/booking-email'
import { sendAddedEmail } from '@/lib/services/meetup-email'
import { canGetSignInLink, isActiveMember } from '@/lib/meetup-permissions'
import type { Defer } from '@/lib/services/booking'
import type { ApproveMemberInput } from '@/lib/validators/meetup-hub'

/**
 * Meetup groups and their members (phase 1: lookup, the pending row made from a poll
 * answer, and the host's approve, rename, remove, restore and "This is me").
 *
 * Server only. Email is private: only listMembersForHost and the mail paths select it,
 * always with an explicit select. Nothing here returns a member's email to a member page.
 */

/** Thrown for host input that passed the schema but still cannot be done. The message is safe to show the host. */
export class MeetupInputError extends Error {}

/** Prisma drops a filter whose value is undefined, so an update keyed on a missing id would touch every row. */
export function requireId(id: unknown): string {
  if (typeof id !== 'string' || id.trim() === '' || id.length > 64) throw new MeetupInputError('That record could not be found.')
  return id
}

export type Link = { label: string; url: string }
export type MemberPublic = { id: string; name: string; handle: string; building: string | null; links: Link[]; timezone: string | null }

/** The only member shape a hub page or member action gets. No email. */
export const MEMBER_PUBLIC_SELECT = {
  id: true,
  name: true,
  handle: true,
  building: true,
  links: true,
  timezone: true,
} as const satisfies Prisma.MeetupMemberSelect

/** At most `max` `{ label, url }` pairs whose url is http or https. Anything else in the column is dropped. */
export function parseLinks(value: Prisma.JsonValue, max: number): Link[] {
  if (!Array.isArray(value)) return []
  const out: Link[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const { label, url } = entry as Record<string, unknown>
    if (typeof label !== 'string' || typeof url !== 'string' || !/^https?:\/\//i.test(url)) continue
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue
    } catch {
      continue
    }
    out.push({ label: label.slice(0, 40), url })
    if (out.length >= max) break
  }
  return out
}

export function toMemberPublic(row: { id: string; name: string; handle: string; building: string | null; links: Prisma.JsonValue; timezone: string | null }): MemberPublic {
  return { id: row.id, name: row.name, handle: row.handle, building: row.building, links: parseLinks(row.links, 5), timezone: row.timezone }
}

export async function getGroup(slug: string): Promise<{ id: string; slug: string; name: string; blurb: string | null } | null> {
  return prisma.meetupGroup.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, blurb: true } })
}

/** The group a session belongs to, for the recap and session pages. Null when the poll has no group. */
export async function getGroupForPoll(slug: string): Promise<{ id: string; slug: string; name: string; blurb: string | null } | null> {
  const poll = await prisma.groupPoll.findUnique({ where: { slug }, select: { group: { select: { id: true, slug: true, name: true, blurb: true } } } })
  return poll?.group ?? null
}

/** For the dashboard: one members table per group. `hostMemberId` marks the host's own row. */
export async function listGroups(): Promise<{ id: string; slug: string; name: string; hostMemberId: string | null }[]> {
  return prisma.meetupGroup.findMany({ orderBy: { createdAt: 'asc' }, select: { id: true, slug: true, name: true, hostMemberId: true } })
}

/** The soonest decided session that has not ended yet, else the newest undecided one still open. */
export function pickNextSession<P extends { createdAt: Date; closedAt: Date | null; chosen: { startsAt: Date; endsAt: Date } | null }>(polls: P[], now: Date): P | null {
  const upcoming = polls
    .filter(p => p.chosen && p.chosen.endsAt.getTime() > now.getTime())
    .sort((a, b) => a.chosen!.startsAt.getTime() - b.chosen!.startsAt.getTime())
  if (upcoming[0]) return upcoming[0]
  const undecided = polls.filter(p => !p.chosen && !p.closedAt).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  return undecided[0] ?? null
}

export async function nextGroupSession(groupId: string): Promise<{ slug: string; title: string; startsAt: string | null; timezone: string } | null> {
  requireId(groupId)
  const polls = await prisma.groupPoll.findMany({
    where: { groupId },
    select: { slug: true, title: true, timezone: true, createdAt: true, closedAt: true, chosenOptionId: true, options: { select: { id: true, startsAt: true, endsAt: true } } },
  })
  const next = pickNextSession(
    polls.map(p => ({ ...p, chosen: p.options.find(o => o.id === p.chosenOptionId) ?? null })),
    new Date(),
  )
  return next ? { slug: next.slug, title: next.title, startsAt: next.chosen?.startsAt.toISOString() ?? null, timezone: next.timezone } : null
}

// Handles

const HANDLE_MAX = 30

/** "Siddh Pammi" is "siddh-pammi". Always matches the handle rule in validators/meetup-hub. */
export function handleBase(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, HANDLE_MAX)
    .replace(/-+$/g, '')
  return base.length >= 2 ? base : `member${base ? `-${base}` : ''}`
}

/** The base handle, or the base with the lowest free number after it. */
export function handleFromName(name: string, taken: Set<string>): string {
  const base = handleBase(name)
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) {
    const suffix = `-${n}`
    const candidate = `${base.slice(0, HANDLE_MAX - suffix.length).replace(/-+$/g, '')}${suffix}`
    if (!taken.has(candidate)) return candidate
  }
}

type Tx = Prisma.TransactionClient

/** Every insert into MeetupMember for a group runs under this lock, so the email check, the pending cap and the handle pick cannot race. */
async function lockGroup(tx: Tx, groupId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "MeetupGroup" WHERE "id" = ${groupId} FOR UPDATE`
  return rows.length === 1
}

async function freeHandle(tx: Tx, groupId: string, name: string): Promise<string> {
  const base = handleBase(name)
  const rows = await tx.meetupMember.findMany({ where: { groupId, handle: { startsWith: base.slice(0, HANDLE_MAX - 4) } }, select: { handle: true } })
  return handleFromName(name, new Set(rows.map(r => r.handle)))
}

function findByEmail(tx: Tx, groupId: string, email: string) {
  return tx.meetupMember.findFirst({
    where: { groupId, email: { equals: email, mode: 'insensitive' } },
    select: { id: true, approvedAt: true, removedAt: true },
  })
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
}

/** Retries once when a rename elsewhere took the handle between the pick and the insert. */
async function withHandleRetry<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task()
  } catch (err) {
    if (!isUniqueViolation(err)) throw err
    return task()
  }
}

// The pending row made from a poll answer

const MAX_PENDING_PER_GROUP = 30

/**
 * Called by requestSignIn when an address has no member row. When the address is on a poll
 * answer in the group, makes a pending row named from the oldest such answer. The row is what
 * stops a second owner text. Returns true only when a row was made.
 */
export async function createPendingFromPollAnswer(groupId: string, email: string): Promise<boolean> {
  const address = email.trim().toLowerCase()
  const answer = await prisma.groupPollResponse.findFirst({
    where: { poll: { groupId }, email: { equals: address, mode: 'insensitive' } },
    orderBy: { createdAt: 'asc' },
    select: { name: true },
  })
  if (!answer) return false
  const name = answer.name.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'New member'

  return withHandleRetry(() =>
    prisma.$transaction(async tx => {
      if (!(await lockGroup(tx, groupId))) return false
      if (await findByEmail(tx, groupId, address)) return false
      const pending = await tx.meetupMember.count({ where: { groupId, approvedAt: null, removedAt: null } })
      if (pending >= MAX_PENDING_PER_GROUP) return false
      await tx.meetupMember.create({ data: { groupId, email: address, name, handle: await freeHandle(tx, groupId, name) }, select: { id: true } })
      return true
    }),
  )
}

// Host only, called from dashboard actions

export type MemberAdminState = 'member' | 'approved' | 'pending' | 'candidate' | 'removed'

export type MemberAdminRow = {
  id: string | null
  responseId: string | null
  name: string
  handle: string | null
  email: string
  state: MemberAdminState
  /** Titles of the sessions this address answered a poll for, oldest first. */
  sessions: string[]
  approvedAt: string | null
  /** Has signed in at least once. */
  verified: boolean
  /** The group's hostMemberId points at this row. */
  host: boolean
}

export function memberAdminState(row: { approvedAt: Date | null; removedAt: Date | null; verifiedAt: Date | null }): Exclude<MemberAdminState, 'candidate'> {
  if (row.removedAt) return 'removed'
  if (!row.approvedAt) return 'pending'
  return isActiveMember(row) ? 'member' : 'approved'
}

/** The one hub query that selects email. Dashboard only. Candidates are poll answers with an email and no member row. */
export async function listMembersForHost(groupId: string): Promise<MemberAdminRow[]> {
  requireId(groupId)
  const [group, members, answers] = await Promise.all([
    prisma.meetupGroup.findUnique({ where: { id: groupId }, select: { hostMemberId: true } }),
    prisma.meetupMember.findMany({
      where: { groupId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, handle: true, email: true, approvedAt: true, removedAt: true, verifiedAt: true },
    }),
    prisma.groupPollResponse.findMany({
      where: { poll: { groupId }, email: { not: null } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, email: true, poll: { select: { id: true, title: true, createdAt: true } } },
    }),
  ])
  if (!group) return []

  const byEmail = new Map<string, { responseId: string; name: string; polls: Map<string, { title: string; at: number }> }>()
  for (const a of answers) {
    const email = a.email?.trim().toLowerCase()
    if (!email) continue
    const entry = byEmail.get(email) ?? { responseId: a.id, name: a.name, polls: new Map() }
    entry.polls.set(a.poll.id, { title: a.poll.title, at: a.poll.createdAt.getTime() })
    byEmail.set(email, entry)
  }
  const sessionsFor = (email: string) =>
    [...(byEmail.get(email)?.polls.values() ?? [])].sort((x, y) => x.at - y.at).map(p => p.title)

  const rows: MemberAdminRow[] = members.map(m => ({
    id: m.id,
    responseId: null,
    name: m.name,
    handle: m.handle,
    email: m.email,
    state: memberAdminState(m),
    sessions: sessionsFor(m.email.toLowerCase()),
    approvedAt: m.approvedAt?.toISOString() ?? null,
    verified: m.verifiedAt !== null,
    host: group.hostMemberId === m.id,
  }))

  const withRow = new Set(members.map(m => m.email.toLowerCase()))
  for (const [email, entry] of byEmail) {
    if (withRow.has(email)) continue
    rows.push({
      id: null,
      responseId: entry.responseId,
      name: entry.name,
      handle: null,
      email,
      state: 'candidate',
      sessions: sessionsFor(email),
      approvedAt: null,
      verified: false,
      host: false,
    })
  }
  return rows
}

/**
 * Approves a pending row, or adds a candidate straight from their poll answer, under the
 * display name the host typed. With sendWelcome, "You've been added" goes once: the claim on
 * welcomeSentAt comes before the send.
 */
export async function approveMember(input: ApproveMemberInput, ctx: { defer?: Defer }): Promise<{ id: string }> {
  requireId(input.groupId)
  const group = await prisma.meetupGroup.findUnique({ where: { id: input.groupId }, select: { id: true, slug: true, name: true } })
  if (!group) throw new MeetupInputError('That group no longer exists.')
  const now = new Date()
  const removed = new MeetupInputError('That person was removed. Restore them from the Removed list first.')
  let memberId: string

  if (input.memberId !== undefined) {
    requireId(input.memberId)
    const row = await prisma.meetupMember.findFirst({ where: { id: input.memberId, groupId: group.id }, select: { id: true, removedAt: true } })
    if (!row) throw new MeetupInputError('That person is not in this group.')
    if (row.removedAt) throw removed
    // The cursor starts at approval, so nobody gets a backlog when the digest arrives.
    await prisma.meetupMember.updateMany({ where: { id: row.id, approvedAt: null }, data: { approvedAt: now, digestCursorAt: now } })
    await prisma.meetupMember.update({ where: { id: row.id }, data: { name: input.name } })
    memberId = row.id
  } else {
    requireId(input.responseId)
    const response = await prisma.groupPollResponse.findFirst({ where: { id: input.responseId, poll: { groupId: group.id } }, select: { email: true } })
    const email = response?.email?.trim().toLowerCase()
    if (!email) throw new MeetupInputError('That poll answer has no email address, so there is no one to add.')
    memberId = await withHandleRetry(() =>
      prisma.$transaction(async tx => {
        if (!(await lockGroup(tx, group.id))) throw new MeetupInputError('That group no longer exists.')
        const existing = await findByEmail(tx, group.id, email)
        if (existing?.removedAt) throw removed
        if (existing) {
          await tx.meetupMember.updateMany({ where: { id: existing.id, approvedAt: null }, data: { approvedAt: now, digestCursorAt: now } })
          await tx.meetupMember.update({ where: { id: existing.id }, data: { name: input.name } })
          return existing.id
        }
        const created = await tx.meetupMember.create({
          data: { groupId: group.id, email, name: input.name, handle: await freeHandle(tx, group.id, input.name), approvedAt: now, digestCursorAt: now },
          select: { id: true },
        })
        return created.id
      }),
    )
  }

  if (input.sendWelcome) {
    const claimed = await prisma.meetupMember.updateMany({
      where: { id: memberId, welcomeSentAt: null, approvedAt: { not: null }, removedAt: null },
      data: { welcomeSentAt: now },
    })
    if (claimed.count === 1) {
      const row = await prisma.meetupMember.findUnique({ where: { id: memberId }, select: { email: true } })
      if (row) {
        const task = async () => {
          await sendAddedEmail(row.email, { memberId, groupName: group.name, url: `${appUrl()}/meet/hub/${group.slug}/sign-in` })
        }
        if (ctx.defer) ctx.defer(task)
        else await task()
      }
    }
  }
  return { id: memberId }
}

export async function renameMember(memberId: string, name: string, handle: string): Promise<{ ok: true } | { ok: false; error: 'handle_taken' }> {
  requireId(memberId)
  try {
    const updated = await prisma.meetupMember.updateMany({ where: { id: memberId }, data: { name, handle: handle.toLowerCase() } })
    if (updated.count === 0) throw new MeetupInputError('That person is no longer in the members table.')
    return { ok: true }
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, error: 'handle_taken' }
    throw err
  }
}

/** Soft delete. Bumping sessionVersion ends every session at once, and the row keeps a poll answer from bringing them back. */
export async function removeMember(memberId: string): Promise<void> {
  requireId(memberId)
  await prisma.$transaction([
    prisma.meetupMember.updateMany({ where: { id: memberId, removedAt: null }, data: { removedAt: new Date(), sessionVersion: { increment: 1 } } }),
    prisma.meetupGroup.updateMany({ where: { hostMemberId: memberId }, data: { hostMemberId: null } }),
  ])
}

/** Back to the state they were in before removal. Old cookies stay dead, so a restored member signs in again. */
export async function restoreMember(memberId: string): Promise<void> {
  requireId(memberId)
  await prisma.meetupMember.updateMany({ where: { id: memberId, removedAt: { not: null } }, data: { removedAt: null } })
}

/** "This is me": the host's own member row in the group. */
export async function setHostMember(groupId: string, memberId: string): Promise<void> {
  requireId(groupId)
  requireId(memberId)
  const row = await prisma.meetupMember.findFirst({ where: { id: memberId, groupId }, select: { approvedAt: true, removedAt: true } })
  if (!row || !canGetSignInLink(row)) throw new MeetupInputError('Pick an approved member of this group.')
  await prisma.meetupGroup.update({ where: { id: groupId }, data: { hostMemberId: memberId } })
}

/**
 * The group chat's join link and its QR code, for a signed in member's hub page only.
 * Kept out of getGroup so no visitor facing query carries it. Only https links are shown.
 */
export async function getGroupChat(groupId: string): Promise<{ url: string; qr: string } | null> {
  const row = await prisma.meetupGroup.findUnique({ where: { id: groupId }, select: { chatUrl: true } })
  const url = row?.chatUrl?.trim()
  if (!url || !url.startsWith('https://')) return null
  return { url, qr: await QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: 'M' }) }
}
