import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { canEditResource, canReadResources, type Viewer } from '../meetup-permissions'
import { resourceSchema } from '../validators/meetup-hub'

const visitor: Viewer = { member: null, host: false }
const host: Viewer = { member: null, host: true }
const ana: Viewer = { member: { id: 'ana', groupId: 'g1' }, host: false }
const hostMember: Viewer = { member: { id: 'alex', groupId: 'g1' }, host: false }
const outsider: Viewer = { member: { id: 'ana', groupId: 'g2' }, host: false }

describe('canReadResources', () => {
  test('visitor: no', () => assert.equal(canReadResources(visitor, 'g1'), false))
  test('member of the group: yes', () => assert.equal(canReadResources(ana, 'g1'), true))
  test('member of another group: no', () => assert.equal(canReadResources(outsider, 'g1'), false))
  test('host: yes', () => assert.equal(canReadResources(host, 'g1'), true))
})

describe('canEditResource', () => {
  const own = { groupId: 'g1', addedById: 'ana' }
  const others = { groupId: 'g1', addedById: 'bo' }
  const seeded = { groupId: 'g1', addedById: null }
  test('visitor: never', () => assert.equal(canEditResource(visitor, own, 'alex'), false))
  test('member, their own: yes', () => assert.equal(canEditResource(ana, own, 'alex'), true))
  test('member, someone else\'s: no', () => assert.equal(canEditResource(ana, others, 'alex'), false))
  test('member, a seeded one: no', () => assert.equal(canEditResource(ana, seeded, 'alex'), false))
  test('same member id in another group: no', () => assert.equal(canEditResource(outsider, own, 'alex'), false))
  test('host member: anything', () => assert.equal(canEditResource(hostMember, others, 'alex'), true))
  test('host member, seeded: yes', () => assert.equal(canEditResource(hostMember, seeded, 'alex'), true))
  test('no host member set, seeded: member cannot', () => assert.equal(canEditResource(ana, seeded, null), false))
  test('dashboard host: anything', () => assert.equal(canEditResource(host, others, null), true))
})

describe('resourceSchema', () => {
  const base = { group: 'g', id: '', name: 'n8n', url: 'https://n8n.io', layer: 'automation', summary: 'Workflow automation.', stack: '' }
  test('a plain one passes, blanks become null', () => {
    const r = resourceSchema.parse(base)
    assert.equal(r.id, null)
    assert.equal(r.stack, null)
  })
  test('no link is fine', () => assert.equal(resourceSchema.parse({ ...base, url: '' }).url, null))
  test('a javascript link is refused', () => assert.equal(resourceSchema.safeParse({ ...base, url: 'javascript:alert(1)' }).success, false))
  test('an unknown layer is refused', () => assert.equal(resourceSchema.safeParse({ ...base, layer: 'nope' }).success, false))
  test('a name is required', () => assert.equal(resourceSchema.safeParse({ ...base, name: '  ' }).success, false))
})
