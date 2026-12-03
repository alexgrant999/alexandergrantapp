'use server'

import { after } from 'next/server'
import { approveMember, removeMember, renameMember, restoreMember, setHostMember } from '@/lib/services/meetup-hub'
import { approveMemberSchema, meetupIdSchema, renameMemberSchema, setHostMemberSchema } from '@/lib/validators/meetup-hub'
import { FAILED, run as runHost, type ActionResult } from '@/app/dashboard/meetups/host-run'

const PATHS = ['/dashboard/meetups', '/dashboard/meetups/[id]/recap']

const FIELD_ERRORS: Record<string, string> = {
  name: 'A display name needs 1 to 60 characters.',
  handle: 'A page address is 2 to 30 letters, numbers and hyphens, starting with a letter or number.',
}

function invalid(issues: { path: PropertyKey[] }[]): ActionResult {
  const field = String(issues[0]?.path[0] ?? '')
  return { ok: false, error: FIELD_ERRORS[field] ?? FAILED.error }
}

const run = (task: () => Promise<ActionResult | void>) => runHost(task, PATHS)

export async function approveMemberAction(input: unknown): Promise<ActionResult> {
  return run(async () => {
    const parsed = approveMemberSchema.safeParse(input)
    if (!parsed.success) return invalid(parsed.error.issues)
    const { id } = await approveMember(parsed.data, { defer: after })
    return { ok: true, id }
  })
}

export async function renameMemberAction(input: unknown): Promise<ActionResult> {
  return run(async () => {
    const parsed = renameMemberSchema.safeParse(input)
    if (!parsed.success) return invalid(parsed.error.issues)
    const result = await renameMember(parsed.data.memberId, parsed.data.name, parsed.data.handle)
    if (!result.ok) return { ok: false, error: 'Someone else already has that page address. Pick another.' }
  })
}

export async function removeMemberAction(memberId: string): Promise<ActionResult> {
  return run(async () => {
    const id = meetupIdSchema.safeParse(memberId)
    if (!id.success) return FAILED
    await removeMember(id.data)
  })
}

export async function restoreMemberAction(memberId: string): Promise<ActionResult> {
  return run(async () => {
    const id = meetupIdSchema.safeParse(memberId)
    if (!id.success) return FAILED
    await restoreMember(id.data)
  })
}

export async function setHostMemberAction(groupId: string, memberId: string): Promise<ActionResult> {
  return run(async () => {
    const parsed = setHostMemberSchema.safeParse({ groupId, memberId })
    if (!parsed.success) return FAILED
    await setHostMember(parsed.data.groupId, parsed.data.memberId)
  })
}
