import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  canGetSignInLink,
  canLoadRecapImage,
  canReadRecap,
  canSeeRecapImage,
  canSeeRecapItem,
  isActiveMember,
  viewerFrom,
  type MemberState,
  type RecapAccess,
  type Viewer,
} from '@/lib/meetup-permissions'

const T = new Date('2026-12-03T00:00:00Z')

// Member rows in every state, all in group g1.
const STATES: Record<string, MemberState> = {
  pending: { approvedAt: null, removedAt: null, verifiedAt: null },
  dismissed: { approvedAt: null, removedAt: T, verifiedAt: null },
  approved: { approvedAt: T, removedAt: null, verifiedAt: null },
  member: { approvedAt: T, removedAt: null, verifiedAt: T },
  removed: { approvedAt: T, removedAt: T, verifiedAt: T },
  removedBeforeSignIn: { approvedAt: T, removedAt: T, verifiedAt: null },
  verifiedNotApproved: { approvedAt: null, removedAt: null, verifiedAt: T },
}

describe('member states', () => {
  const expected: Record<string, { active: boolean; link: boolean }> = {
    pending: { active: false, link: false },
    dismissed: { active: false, link: false },
    approved: { active: false, link: true },
    member: { active: true, link: true },
    removed: { active: false, link: false },
    removedBeforeSignIn: { active: false, link: false },
    verifiedNotApproved: { active: false, link: false },
  }
  for (const [state, row] of Object.entries(STATES)) {
    test(`${state}: active ${expected[state].active}, sign in link ${expected[state].link}`, () => {
      assert.equal(isActiveMember(row), expected[state].active)
      assert.equal(canGetSignInLink(row), expected[state].link)
    })
  }
})

// The roles, each built the way currentViewer builds one: through viewerFrom, so a row that is not active is a visitor.
const ROLES: Record<string, Viewer> = {
  visitor: viewerFrom(null, false),
  pending: viewerFrom({ id: 'm-pending', groupId: 'g1', ...STATES.pending }, false),
  approvedNotSignedIn: viewerFrom({ id: 'm-approved', groupId: 'g1', ...STATES.approved }, false),
  removed: viewerFrom({ id: 'm-removed', groupId: 'g1', ...STATES.removed }, false),
  member: viewerFrom({ id: 'm-1', groupId: 'g1', ...STATES.member }, false),
  memberOfOtherGroup: viewerFrom({ id: 'm-2', groupId: 'g2', ...STATES.member }, false),
  host: viewerFrom(null, true),
  hostWithMemberRow: viewerFrom({ id: 'm-host', groupId: 'g1', ...STATES.member }, true),
}

test('viewerFrom keeps only active rows', () => {
  assert.deepEqual(ROLES.pending, { member: null, host: false })
  assert.deepEqual(ROLES.approvedNotSignedIn, { member: null, host: false })
  assert.deepEqual(ROLES.removed, { member: null, host: false })
  assert.deepEqual(ROLES.member, { member: { id: 'm-1', groupId: 'g1' }, host: false })
})

const RECAPS = {
  draftMembers: { groupId: 'g1', visibility: 'members', publishedAt: null, publicConfirmedAt: null },
  draftPublic: { groupId: 'g1', visibility: 'public', publishedAt: null, publicConfirmedAt: T },
  members: { groupId: 'g1', visibility: 'members', publishedAt: T, publicConfirmedAt: null },
  public: { groupId: 'g1', visibility: 'public', publishedAt: T, publicConfirmedAt: T },
  publicUnconfirmed: { groupId: 'g1', visibility: 'public', publishedAt: T, publicConfirmedAt: null },
  unknownVisibility: { groupId: 'g1', visibility: 'Public', publishedAt: T, publicConfirmedAt: T },
  noGroupMembers: { groupId: null, visibility: 'members', publishedAt: T, publicConfirmedAt: null },
  noGroupPublic: { groupId: null, visibility: 'public', publishedAt: T, publicConfirmedAt: T },
} as const

type RecapName = keyof typeof RECAPS
const NONE_BUT_PUBLIC: Record<RecapName, RecapAccess> = {
  draftMembers: 'none',
  draftPublic: 'none',
  members: 'none',
  public: 'public',
  publicUnconfirmed: 'none',
  unknownVisibility: 'none',
  noGroupMembers: 'none',
  noGroupPublic: 'public',
}
const ALL_FULL: Record<RecapName, RecapAccess> = {
  draftMembers: 'full',
  draftPublic: 'full',
  members: 'full',
  public: 'full',
  publicUnconfirmed: 'full',
  unknownVisibility: 'full',
  noGroupMembers: 'full',
  noGroupPublic: 'full',
}

const ACCESS: Record<string, Record<RecapName, RecapAccess>> = {
  visitor: NONE_BUT_PUBLIC,
  pending: NONE_BUT_PUBLIC,
  approvedNotSignedIn: NONE_BUT_PUBLIC,
  removed: NONE_BUT_PUBLIC,
  member: {
    draftMembers: 'none',
    draftPublic: 'none',
    members: 'full',
    public: 'full',
    publicUnconfirmed: 'full',
    unknownVisibility: 'full',
    noGroupMembers: 'none',
    noGroupPublic: 'public',
  },
  memberOfOtherGroup: NONE_BUT_PUBLIC,
  host: ALL_FULL,
  hostWithMemberRow: ALL_FULL,
}

describe('canReadRecap, every role against every recap', () => {
  for (const [role, viewer] of Object.entries(ROLES)) {
    for (const [name, recap] of Object.entries(RECAPS) as [RecapName, (typeof RECAPS)[RecapName]][]) {
      test(`${role} on ${name}: ${ACCESS[role][name]}`, () => {
        assert.equal(canReadRecap(viewer, recap), ACCESS[role][name])
      })
    }
  }
})

const ITEMS = {
  demo: { kind: 'demo', membersOnly: false, imageMembersOnly: false, heldBack: false, checkedAt: T },
  cost: { kind: 'cost', membersOnly: false, imageMembersOnly: false, heldBack: false, checkedAt: T },
  membersOnly: { kind: 'decision', membersOnly: true, imageMembersOnly: false, heldBack: false, checkedAt: T },
  imageMembersOnly: { kind: 'demo', membersOnly: false, imageMembersOnly: true, heldBack: false, checkedAt: T },
  heldBack: { kind: 'demo', membersOnly: false, imageMembersOnly: false, heldBack: true, checkedAt: T },
  heldBackCost: { kind: 'cost', membersOnly: false, imageMembersOnly: false, heldBack: true, checkedAt: T },
  unchecked: { kind: 'demo', membersOnly: false, imageMembersOnly: false, heldBack: false, checkedAt: null },
} as const

type ItemName = keyof typeof ITEMS
const SEE: Record<'full' | 'public', Record<ItemName, { item: boolean; image: boolean }>> = {
  full: {
    demo: { item: true, image: true },
    cost: { item: true, image: true },
    membersOnly: { item: true, image: true },
    imageMembersOnly: { item: true, image: true },
    heldBack: { item: false, image: false },
    heldBackCost: { item: false, image: false },
    unchecked: { item: false, image: false },
  },
  public: {
    demo: { item: true, image: true },
    cost: { item: false, image: false },
    membersOnly: { item: false, image: false },
    imageMembersOnly: { item: true, image: false },
    heldBack: { item: false, image: false },
    heldBackCost: { item: false, image: false },
    unchecked: { item: false, image: false },
  },
}

describe('canSeeRecapItem and canSeeRecapImage, every access against every item flag', () => {
  for (const access of ['full', 'public'] as const) {
    for (const [name, item] of Object.entries(ITEMS) as [ItemName, (typeof ITEMS)[ItemName]][]) {
      test(`${access} on ${name}: item ${SEE[access][name].item}, image ${SEE[access][name].image}`, () => {
        assert.equal(canSeeRecapItem(access, item), SEE[access][name].item)
        assert.equal(canSeeRecapImage(access, item), SEE[access][name].image)
      })
    }
  }
})

describe('canLoadRecapImage, every role, recap and item', () => {
  for (const [role, viewer] of Object.entries(ROLES)) {
    for (const [recapName, recap] of Object.entries(RECAPS) as [RecapName, (typeof RECAPS)[RecapName]][]) {
      for (const [itemName, item] of Object.entries(ITEMS) as [ItemName, (typeof ITEMS)[ItemName]][]) {
        const access = ACCESS[role][recapName]
        const expected = viewer.host ? true : access === 'none' ? false : SEE[access][itemName].image
        test(`${role}, ${recapName}, ${itemName}: ${expected}`, () => {
          assert.equal(canLoadRecapImage(viewer, recap, item), expected)
        })
      }
    }
  }
})
