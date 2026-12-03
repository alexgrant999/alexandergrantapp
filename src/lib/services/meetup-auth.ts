import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/db/prisma'
import { hasSession } from '@/lib/auth/session'
import { appUrl } from '@/lib/services/booking-email'
import { sendOwnerText } from '@/lib/services/booking-reminders'
import { sendSignInEmail } from '@/lib/services/meetup-email'
import { createPendingFromPollAnswer, MEMBER_PUBLIC_SELECT, requireId, toMemberPublic, type MemberPublic } from '@/lib/services/meetup-hub'
import { canGetSignInLink, isActiveMember, type Viewer } from '@/lib/meetup-permissions'
import { MEMBER_COOKIE_PREFIX, signInTokenSchema, type RequestSignInInput } from '@/lib/validators/meetup-hub'
import type { Defer } from '@/lib/services/booking'

/**
 * Sign in by emailed link, and the member session cookie.
 *
 * One secret, SESSION_SECRET, signs the dashboard cookie, booking manage links and these.
 * The dashboard cookie is an HMAC over a bare number, so every payload signed here starts
 * with its own purpose prefix (`member:`), and a value of one kind never verifies as another.
 * Tokens are never logged or stored, only their sha256.
 *
 * Pure functions (token hashing, liveness, rate limit decision, cookie signing and checking)
 * do no I/O and are tested in src/lib/__tests__/meetup-auth.test.ts.
 */

export const SIGN_IN_TOKEN_TTL_MS = 30 * 60_000
export const MEMBER_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30
export const SIGN_IN_LIMITS = { perMember15Min: 3, perMemberDay: 8, perIpHour: 10 } as const

// Pure

/** 32 random bytes, base64url, and the sha256 hex that is stored in its place. */
export function newSignInToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(32).toString('base64url')
  return { token, tokenHash: crypto.createHash('sha256').update(token).digest('hex') }
}

/** Null for anything that is not the shape newSignInToken makes, so junk never reaches a query. */
export function hashSignInToken(token: string): string | null {
  if (!signInTokenSchema.safeParse(token).success) return null
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function signInTokenLive(row: { usedAt: Date | null; expiresAt: Date }, now: Date): boolean {
  return row.usedAt === null && row.expiresAt.getTime() > now.getTime()
}

/** True when one more link would break a limit. `ipHour` is null when the request had no address. */
export function signInRateLimited(counts: { member15Min: number; memberDay: number; ipHour: number | null }): boolean {
  return (
    counts.member15Min >= SIGN_IN_LIMITS.perMember15Min ||
    counts.memberDay >= SIGN_IN_LIMITS.perMemberDay ||
    (counts.ipHour !== null && counts.ipHour >= SIGN_IN_LIMITS.perIpHour)
  )
}

export function signInUrl(groupSlug: string, token: string): string {
  return `${appUrl()}/meet/hub/${encodeURIComponent(groupSlug)}/sign-in/${token}`
}

export function memberCookieName(groupSlug: string): string {
  return `${MEMBER_COOKIE_PREFIX}${groupSlug}`
}

/** Use for setting and for deleting, so the path matches. Not renewed on use. */
export function memberCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/meet',
    maxAge: MEMBER_COOKIE_MAX_AGE_SECONDS,
  }
}

function hmac(payload: string): string | null {
  const secret = process.env.SESSION_SECRET
  if (!secret) return null
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url')
}

function memberPayload(groupId: string, memberId: string, sessionVersion: number, expiresAtMs: number): string {
  return `member:${groupId}:${memberId}:${sessionVersion}:${expiresAtMs}`
}

/** `<memberId>.<sessionVersion>.<expiresAtMs>.<hmac>`, good for 30 days. */
export function signMemberCookie(member: { id: string; groupId: string; sessionVersion: number }, now: number = Date.now()): string {
  const expiresAtMs = now + MEMBER_COOKIE_MAX_AGE_SECONDS * 1000
  const signature = hmac(memberPayload(member.groupId, member.id, member.sessionVersion, expiresAtMs))
  if (!signature) throw new Error('SESSION_SECRET is not set')
  return `${member.id}.${member.sessionVersion}.${expiresAtMs}.${signature}`
}

const MEMBER_COOKIE_SHAPE = /^([A-Za-z0-9_-]{1,64})\.(\d{1,9})\.(\d{1,15})\.([A-Za-z0-9_-]{43})$/

/** The member id and session version a cookie claims, once its signature, group and expiry check out. The row still has to be checked. */
export function verifyMemberCookie(value: string | undefined, groupId: string, now: number = Date.now()): { memberId: string; sessionVersion: number } | null {
  if (!value) return null
  const match = MEMBER_COOKIE_SHAPE.exec(value)
  if (!match) return null
  const [, memberId, version, expires, signature] = match
  const sessionVersion = Number(version)
  const expiresAtMs = Number(expires)
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= now) return null
  const expected = hmac(memberPayload(groupId, memberId, sessionVersion, expiresAtMs))
  if (!expected) return null
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  return { memberId, sessionVersion }
}

/** Same hash as the poll service's, so a person's address reads the same in both tables. */
function hashIp(ip: string | null): string | null {
  if (!ip) return null
  return crypto.createHmac('sha256', process.env.SESSION_SECRET ?? '').update(`ip:${ip}`).digest('hex').slice(0, 32)
}

// Sign in

export type RequestSignInResult = { ok: true } | { ok: false; error: 'rate_limited' }

const OK: RequestSignInResult = { ok: true }

async function dispatch(task: () => Promise<void>, defer?: Defer): Promise<void> {
  if (defer) defer(task)
  else await task()
}

/**
 * Every outcome looks the same to the person asking: the action maps all of them to one
 * neutral message. Approved and not removed: a link is emailed. Pending or removed: nothing.
 * No row but on a poll answer in the group: a pending row and one text to the host.
 */
export async function requestSignIn(input: RequestSignInInput, ctx: { ip: string | null; defer?: Defer }): Promise<RequestSignInResult> {
  const group = await prisma.meetupGroup.findUnique({ where: { slug: input.group }, select: { id: true, slug: true, name: true } })
  if (!group) return OK
  const email = input.email.trim().toLowerCase()

  const member = await prisma.meetupMember.findFirst({
    where: { groupId: group.id, email: { equals: email, mode: 'insensitive' } },
    select: { id: true, email: true, name: true, approvedAt: true, removedAt: true, verifiedAt: true },
  })

  if (!member) {
    if (await createPendingFromPollAnswer(group.id, email)) {
      // No member text in it: the name came from a public poll form.
      await dispatch(() => sendOwnerText(`Someone who answered the poll asked to join the hub. ${appUrl()}/dashboard/meetups`, `hub join ${group.id}`), ctx.defer)
    }
    return OK
  }
  if (!canGetSignInLink(member)) return OK

  const now = Date.now()
  const ipHash = hashIp(ctx.ip)
  const { token, tokenHash } = newSignInToken()
  // The row lock makes the per member limits exact under concurrent requests. The address limit is best effort.
  const issued = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "MeetupMember" WHERE "id" = ${member.id} FOR UPDATE`
    const member15Min = await tx.meetupLoginToken.count({ where: { memberId: member.id, createdAt: { gt: new Date(now - 15 * 60_000) } } })
    const memberDay = await tx.meetupLoginToken.count({ where: { memberId: member.id, createdAt: { gt: new Date(now - 24 * 60 * 60_000) } } })
    const ipHour = ipHash ? await tx.meetupLoginToken.count({ where: { ipHash, createdAt: { gt: new Date(now - 60 * 60_000) } } }) : null
    if (signInRateLimited({ member15Min, memberDay, ipHour })) return false
    await tx.meetupLoginToken.create({ data: { memberId: member.id, tokenHash, expiresAt: new Date(now + SIGN_IN_TOKEN_TTL_MS), ipHash }, select: { id: true } })
    return true
  })
  if (!issued) return { ok: false, error: 'rate_limited' }

  await dispatch(async () => {
    await sendSignInEmail(member.email, {
      memberId: member.id,
      name: member.verifiedAt ? member.name : null,
      groupName: group.name,
      url: signInUrl(group.slug, token),
    })
  }, ctx.defer)
  return OK
}

/**
 * For the GET page, which redeems nothing because mail scanners open links first.
 * Null when the link is not live for this group. The name only once the member has signed in before.
 */
export async function peekSignInToken(groupSlug: string, token: string): Promise<{ name: string | null } | null> {
  const tokenHash = hashSignInToken(token)
  if (!tokenHash) return null
  const row = await prisma.meetupLoginToken.findUnique({
    where: { tokenHash },
    select: {
      usedAt: true,
      expiresAt: true,
      member: { select: { name: true, approvedAt: true, removedAt: true, verifiedAt: true, group: { select: { slug: true } } } },
    },
  })
  if (!row || row.member.group.slug !== groupSlug || !signInTokenLive(row, new Date()) || !canGetSignInLink(row.member)) return null
  return { name: row.member.verifiedAt ? row.member.name : null }
}

export type MemberCookie = { name: string; value: string; options: ReturnType<typeof memberCookieOptions> }

/** Claims the token in one conditional update, so it works once. Sets verifiedAt on a first sign in. */
export async function redeemSignInToken(
  groupSlug: string,
  token: string,
): Promise<{ ok: true; cookie: MemberCookie } | { ok: false; error: 'expired' }> {
  const expired = { ok: false as const, error: 'expired' as const }
  const tokenHash = hashSignInToken(token)
  if (!tokenHash) return expired
  const now = new Date()

  const claimed = await prisma.meetupLoginToken.updateMany({
    where: { tokenHash, usedAt: null, expiresAt: { gt: now }, member: { approvedAt: { not: null }, removedAt: null, group: { slug: groupSlug } } },
    data: { usedAt: now },
  })
  if (claimed.count !== 1) return expired

  const row = await prisma.meetupLoginToken.findUnique({
    where: { tokenHash },
    select: { member: { select: { id: true, groupId: true, sessionVersion: true } } },
  })
  if (!row) return expired
  await prisma.meetupMember.updateMany({ where: { id: row.member.id, verifiedAt: null }, data: { verifiedAt: now } })

  return { ok: true, cookie: { name: memberCookieName(groupSlug), value: signMemberCookie(row.member, now.getTime()), options: memberCookieOptions() } }
}

// Session

/** The signed in member of this group, checked against the row on every call. */
export async function currentMember(groupId: string): Promise<MemberPublic | null> {
  const group = await prisma.meetupGroup.findUnique({ where: { id: groupId }, select: { slug: true } })
  if (!group) return null
  const jar = await cookies()
  const claim = verifyMemberCookie(jar.get(memberCookieName(group.slug))?.value, groupId)
  if (!claim) return null
  const row = await prisma.meetupMember.findFirst({
    where: { id: claim.memberId, groupId },
    select: { ...MEMBER_PUBLIC_SELECT, approvedAt: true, removedAt: true, verifiedAt: true, sessionVersion: true },
  })
  if (!row || !isActiveMember(row) || row.sessionVersion !== claim.sessionVersion) return null
  return toMemberPublic(row)
}

export async function currentViewer(groupId: string | null): Promise<Viewer> {
  const [member, host] = await Promise.all([groupId ? currentMember(groupId) : Promise.resolve(null), hasSession()])
  return { member: member && groupId ? { id: member.id, groupId } : null, host }
}

/** The viewer for a session page, recap or recap image, which know only the poll's slug. */
export async function viewerForPoll(slug: string): Promise<Viewer> {
  const poll = await prisma.groupPoll.findUnique({ where: { slug }, select: { groupId: true } })
  return currentViewer(poll?.groupId ?? null)
}

/** Ends every session this member has, on every device. */
export async function signOutEverywhere(memberId: string): Promise<void> {
  requireId(memberId)
  await prisma.meetupMember.updateMany({ where: { id: memberId }, data: { sessionVersion: { increment: 1 } } })
}
