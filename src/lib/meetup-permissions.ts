/**
 * Who can read what in the meetup hub. Pure rules, no I/O, so every role and state
 * can be tested against every case in src/lib/__tests__/meetup-permissions.test.ts.
 *
 * Three roles. A visitor has no valid member cookie, which includes candidates,
 * pending and removed people. A member passes isActiveMember with a valid cookie
 * for the group. The host has the dashboard session.
 */

export type Viewer = { member: { id: string; groupId: string } | null; host: boolean }
export type MemberState = { approvedAt: Date | null; removedAt: Date | null; verifiedAt: Date | null }
export type RecapAccess = 'full' | 'public' | 'none'

/** Approved by the host, signed in at least once, not removed. */
export function isActiveMember(row: MemberState): boolean {
  return row.approvedAt !== null && row.verifiedAt !== null && row.removedAt === null
}

/** Sign in links go to approved people who have not been removed, verified or not. */
export function canGetSignInLink(row: Pick<MemberState, 'approvedAt' | 'removedAt'>): boolean {
  return row.approvedAt !== null && row.removedAt === null
}

/** The viewer a member row and the dashboard session add up to. A row that is not active counts as a visitor. */
export function viewerFrom(member: (MemberState & { id: string; groupId: string }) | null, host: boolean): Viewer {
  return { member: member && isActiveMember(member) ? { id: member.id, groupId: member.groupId } : null, host }
}

/**
 * `full` is everything a member sees, `public` is the shared link version, `none` shows nothing.
 * Drafts are host only. A recap counts as public only when its visibility is exactly
 * "public" and the host's confirmation is stored, so a bad value fails closed to members.
 */
export function canReadRecap(
  viewer: Viewer,
  recap: { groupId: string | null; visibility: string; publishedAt: Date | null; publicConfirmedAt: Date | null },
): RecapAccess {
  if (viewer.host) return 'full'
  if (recap.publishedAt === null) return 'none'
  if (viewer.member && recap.groupId !== null && viewer.member.groupId === recap.groupId) return 'full'
  if (recap.visibility === 'public' && recap.publicConfirmedAt !== null) return 'public'
  return 'none'
}

type ItemFlags = { kind: string; membersOnly: boolean; heldBack: boolean; checkedAt: Date | null }

/**
 * Held back and unticked items are hidden from every reader of the page, the host included.
 * The editor shows them. Cost and members only items stay off the public version.
 */
export function canSeeRecapItem(access: 'full' | 'public', item: ItemFlags): boolean {
  if (item.heldBack || item.checkedAt === null) return false
  if (access === 'full') return true
  return item.kind !== 'cost' && !item.membersOnly
}

export function canSeeRecapImage(access: 'full' | 'public', item: ItemFlags & { imageMembersOnly: boolean }): boolean {
  if (!canSeeRecapItem(access, item)) return false
  return access === 'full' || !item.imageMembersOnly
}

/**
 * The image route's rule. The host can load any screenshot, so the editor can preview a
 * draft, a held back or an unticked item. Everyone else follows the page's rules.
 */
export function canLoadRecapImage(
  viewer: Viewer,
  recap: Parameters<typeof canReadRecap>[1],
  item: ItemFlags & { imageMembersOnly: boolean },
): boolean {
  if (viewer.host) return true
  const access = canReadRecap(viewer, recap)
  return access !== 'none' && canSeeRecapImage(access, item)
}

/** The resources list is for members and the host. */
export function canReadResources(viewer: Viewer, groupId: string): boolean {
  return viewer.host || viewer.member?.groupId === groupId
}

/** A member changes or removes what they added. The host, by dashboard session or as the group's host member, changes anything. */
export function canEditResource(viewer: Viewer, resource: { groupId: string; addedById: string | null }, hostMemberId: string | null): boolean {
  if (viewer.host) return true
  if (!viewer.member || viewer.member.groupId !== resource.groupId) return false
  return viewer.member.id === resource.addedById || (hostMemberId !== null && viewer.member.id === hostMemberId)
}
