import { prisma } from '@/lib/db/prisma'
import { canEditResource, canReadResources, type Viewer } from '@/lib/meetup-permissions'
import { MeetupInputError, requireId } from '@/lib/services/meetup-hub'
import { MEETUP_RESOURCE_LAYERS, type ResourceInput, type ResourceLayer } from '@/lib/validators/meetup-hub'

/**
 * The hub's resources: the tools the group uses, where each sits in a stack, and who added it.
 * Members read and add. A member changes their own, the host changes any. Server only.
 */

export const RESOURCE_LAYER_LABELS: Record<ResourceLayer, string> = {
  models: 'Models',
  coding: 'Coding agents and editors',
  agents: 'Running many agents',
  automation: 'Automation and workflows',
  data: 'Data and hosting',
  voice: 'Voice',
  knowledge: 'Notes and knowledge',
  other: 'Everything else',
}

const GROUP_MAX = 300
const MEMBER_DAY_MAX = 25

export type ResourceView = {
  id: string
  name: string
  url: string | null
  layer: ResourceLayer
  summary: string
  stack: string | null
  addedBy: string | null
  canEdit: boolean
}

function isLayer(value: string): value is ResourceLayer {
  return (MEETUP_RESOURCE_LAYERS as readonly string[]).includes(value)
}

/** Every resource of the group, by layer then name. Null when this viewer may not read them. */
export async function listResources(groupId: string, viewer: Viewer): Promise<{ layer: ResourceLayer; label: string; items: ResourceView[] }[] | null> {
  requireId(groupId)
  if (!canReadResources(viewer, groupId)) return null
  const [group, rows] = await Promise.all([
    prisma.meetupGroup.findUnique({ where: { id: groupId }, select: { hostMemberId: true } }),
    prisma.meetupResource.findMany({
      where: { groupId },
      select: { id: true, groupId: true, name: true, url: true, layer: true, summary: true, stack: true, addedById: true, addedBy: { select: { name: true } } },
    }),
  ])
  const hostMemberId = group?.hostMemberId ?? null
  const views = [...rows].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })).map(r => ({
    id: r.id,
    name: r.name,
    url: r.url && /^https?:\/\//i.test(r.url) ? r.url : null,
    layer: isLayer(r.layer) ? r.layer : ('other' as const),
    summary: r.summary,
    stack: r.stack,
    addedBy: r.addedBy?.name ?? null,
    canEdit: canEditResource(viewer, r, hostMemberId),
  }))
  return MEETUP_RESOURCE_LAYERS
    .map(layer => ({ layer, label: RESOURCE_LAYER_LABELS[layer], items: views.filter(v => v.layer === layer) }))
    .filter(g => g.items.length > 0)
}

/** Adds a resource, or changes one when `input.id` is set. Throws MeetupInputError with a message safe to show. */
export async function saveResource(groupId: string, viewer: Viewer, input: ResourceInput): Promise<void> {
  requireId(groupId)
  if (!canReadResources(viewer, groupId)) throw new MeetupInputError('Sign in to add to the list.')
  const group = await prisma.meetupGroup.findUnique({ where: { id: groupId }, select: { hostMemberId: true } })
  if (!group) throw new MeetupInputError('That group could not be found.')
  const data = { name: input.name, url: input.url, layer: input.layer, summary: input.summary, stack: input.stack }

  const same = await prisma.meetupResource.findFirst({
    where: { groupId, name: { equals: input.name, mode: 'insensitive' }, ...(input.id ? { id: { not: input.id } } : {}) },
    select: { id: true },
  })
  if (same) throw new MeetupInputError(`${input.name} is already on the list.`)

  if (input.id) {
    const row = await prisma.meetupResource.findFirst({ where: { id: requireId(input.id), groupId }, select: { groupId: true, addedById: true } })
    if (!row || !canEditResource(viewer, row, group.hostMemberId)) throw new MeetupInputError('Only the person who added that one can change it.')
    await prisma.meetupResource.updateMany({ where: { id: input.id, groupId }, data })
    return
  }

  const addedById = viewer.member?.id ?? group.hostMemberId
  const [total, today] = await Promise.all([
    prisma.meetupResource.count({ where: { groupId } }),
    addedById ? prisma.meetupResource.count({ where: { groupId, addedById, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }) : Promise.resolve(0),
  ])
  if (total >= GROUP_MAX) throw new MeetupInputError('The list is full. Ask Alex to clear some out.')
  if (!viewer.host && today >= MEMBER_DAY_MAX) throw new MeetupInputError('That is a lot for one day. Add more tomorrow.')
  await prisma.meetupResource.create({ data: { ...data, groupId, addedById } })
}

export async function removeResource(groupId: string, viewer: Viewer, id: string): Promise<void> {
  requireId(groupId)
  if (!canReadResources(viewer, groupId)) throw new MeetupInputError('Sign in to change the list.')
  const [group, row] = await Promise.all([
    prisma.meetupGroup.findUnique({ where: { id: groupId }, select: { hostMemberId: true } }),
    prisma.meetupResource.findFirst({ where: { id: requireId(id), groupId }, select: { groupId: true, addedById: true } }),
  ])
  if (!group || !row) return
  if (!canEditResource(viewer, row, group.hostMemberId)) throw new MeetupInputError('Only the person who added that one can remove it.')
  await prisma.meetupResource.deleteMany({ where: { id, groupId } })
}
