import { z } from 'zod'

/** Phase 1 of the meetup hub: sign in, members and recaps. */

export const MEETUP_RECAP_ITEM_KINDS = ['demo', 'topic', 'tool', 'cost', 'decision', 'link'] as const
export const MEETUP_RECAP_VISIBILITY = ['members', 'public'] as const

export type RecapItemKind = (typeof MEETUP_RECAP_ITEM_KINDS)[number]
export type RecapVisibility = (typeof MEETUP_RECAP_VISIBILITY)[number]

const id = z.string().trim().min(1).max(64)
const httpUrl = z
  .string()
  .trim()
  .max(500)
  .url('That link does not look right.')
  .refine(u => /^https?:\/\//i.test(u), 'Links need to start with http or https.')
const linkList = (max: number) => z.array(z.object({ label: z.string().trim().min(1).max(40), url: httpUrl })).max(max)
const handle = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{1,29}$/, 'Use letters, numbers and hyphens.')
const blankToNull = (v: unknown) => (v === '' || v === undefined ? null : v)

export const meetupIdSchema = id
export const groupSlugSchema = z.string().trim().min(1).max(64)

export const requestSignInSchema = z.object({
  group: groupSlugSchema,
  email: z.string().trim().toLowerCase().max(200).pipe(z.email('Please check the email address.')),
  website: z.string().max(200).default(''),
  startedAt: z.coerce.number().int(),
})
export type RequestSignInInput = z.infer<typeof requestSignInSchema>

/** 32 random bytes as base64url is 43 characters. Anything else is refused before it is hashed. */
export const signInTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/)

/** Host only. */
export const renameMemberSchema = z.object({ memberId: id, name: z.string().trim().min(1).max(60), handle })
export type RenameMemberInput = z.infer<typeof renameMemberSchema>

/** Host only. Approve a pending row (memberId) or add a candidate straight from their poll answer (responseId). */
export const approveMemberSchema = z
  .object({
    groupId: id,
    memberId: id.optional(),
    responseId: id.optional(),
    name: z.string().trim().min(1).max(60),
    /** Ticked by default on every approve and add. */
    sendWelcome: z.boolean().default(true),
  })
  .refine(v => !!v.memberId !== !!v.responseId, 'Pick one person.')
export type ApproveMemberInput = z.infer<typeof approveMemberSchema>

export const setHostMemberSchema = z.object({ groupId: id, memberId: id })

const attendee = z.object({
  memberId: z.preprocess(blankToNull, id.nullable()).optional(),
  name: z.string().trim().min(1).max(60),
  note: z.string().trim().max(80).optional(),
})

export const recapSchema = z.object({
  pollId: id,
  summary: z.string().trim().max(2000),
  attendees: z.array(attendee).max(40),
  visibility: z.enum(MEETUP_RECAP_VISIBILITY),
  publicConfirmed: z.boolean().default(false),
})
export type RecapInput = z.infer<typeof recapSchema>

export const recapItemSchema = z.object({
  recapId: id,
  id: id.optional(),
  kind: z.enum(MEETUP_RECAP_ITEM_KINDS),
  memberId: z.preprocess(blankToNull, id.nullable()),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().max(1200).default('').transform(v => v || null),
  links: linkList(4),
  minutes: z.preprocess(blankToNull, z.coerce.number().int().min(1).max(240).nullable()),
  caption: z.string().trim().max(160).default('').transform(v => v || null),
  membersOnly: z.boolean().default(false),
  imageMembersOnly: z.boolean().default(false),
  /** Drafted but waiting for the person to agree. Hidden from every reader until cleared. */
  heldBack: z.boolean().default(false),
  checked: z.boolean().default(false),
})
export type RecapItemInput = z.infer<typeof recapItemSchema>

export const reorderRecapItemsSchema = z.object({ recapId: id, orderedIds: z.array(id).max(200) })

/** `announce` is accepted for the publish panel and does nothing until the log exists (phase 2). */
export const publishRecapSchema = z.object({ published: z.boolean(), announce: z.boolean().default(false) })

/** Where a resource sits in a stack, in the order the page lists them. */
export const MEETUP_RESOURCE_LAYERS = ['models', 'coding', 'agents', 'automation', 'data', 'voice', 'knowledge', 'other'] as const
export type ResourceLayer = (typeof MEETUP_RESOURCE_LAYERS)[number]

export const resourceSchema = z.object({
  group: groupSlugSchema,
  id: z.preprocess(blankToNull, id.nullable()),
  name: z.string().trim().min(1, 'Give it a name.').max(60),
  url: z.preprocess(blankToNull, httpUrl.nullable()),
  layer: z.enum(MEETUP_RESOURCE_LAYERS),
  summary: z.string().trim().min(1, 'Say what it is in a line.').max(200),
  stack: z.string().trim().max(600).default('').transform(v => v || null),
})
export type ResourceInput = z.infer<typeof resourceSchema>

/** Recap screenshots. The type is read from the file's own bytes, never from what the browser says. */
export const RECAP_IMAGE_MAX_BYTES = 2 * 1024 * 1024
export const RECAP_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

/** The member session cookie is mm_<group slug>. */
export const MEMBER_COOKIE_PREFIX = 'mm_'
