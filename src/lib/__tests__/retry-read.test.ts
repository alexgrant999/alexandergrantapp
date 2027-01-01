import { afterEach, beforeEach, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { isUnreachable, retryRead } from '@/lib/db/retry-read'

const known = (code: string) => new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: '5.22.0' })
const init = (code?: string) => new Prisma.PrismaClientInitializationError('failed', '5.22.0', code)

/** Throws each error in turn, then answers. */
function flaky(...errors: unknown[]) {
  const state = { calls: 0 }
  const read = async () => {
    const err = errors[state.calls++]
    if (err) throw err
    return 'slots'
  }
  return { state, read }
}

describe('isUnreachable', () => {
  test('a database that did not answer', () => {
    for (const err of [known('P1001'), known('P1002'), known('P1017'), known('P2024'), init(), init('P1001')]) assert.equal(isUnreachable(err), true)
  })
  test('a database that answered with an error, or something else entirely', () => {
    for (const err of [known('P2021'), known('P2002'), init('P1000'), new Error('no'), null]) assert.equal(isUnreachable(err), false)
  })
})

describe('retryRead', () => {
  beforeEach(() => { mock.method(console, 'warn', () => {}) })
  afterEach(() => mock.restoreAll())

  test('a read that works runs once', async () => {
    const { state, read } = flaky()
    assert.equal(await retryRead('test', read, [0, 0]), 'slots')
    assert.equal(state.calls, 1)
  })
  test('tries again while the database does not answer', async () => {
    const { state, read } = flaky(init(), known('P1001'))
    assert.equal(await retryRead('test', read, [0, 0]), 'slots')
    assert.equal(state.calls, 3)
  })
  test('gives up with the last error when it never answers', async () => {
    const last = known('P2024')
    const { state, read } = flaky(known('P1001'), known('P1001'), last)
    await assert.rejects(retryRead('test', read, [0, 0]), err => err === last)
    assert.equal(state.calls, 3)
  })
  test('an error the database answered with is thrown straight away', async () => {
    const { state, read } = flaky(known('P2021'))
    await assert.rejects(retryRead('test', read, [0, 0]))
    assert.equal(state.calls, 1)
  })
  test('does not start another try once the visitor has waited too long', async () => {
    const { state, read } = flaky(known('P1001'))
    await assert.rejects(retryRead('test', read, [13_000]))
    assert.equal(state.calls, 1)
  })
})
