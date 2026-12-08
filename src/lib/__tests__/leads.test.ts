import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { parseLeadInput } from '@/lib/services/leads'

describe('parseLeadInput', () => {
  test('name and email', () => {
    assert.deepEqual(parseLeadInput('https://example.com/ from Sam Lee <sam@example.com>'), { url: 'https://example.com/', name: 'Sam Lee', email: 'sam@example.com' })
  })
  test('email only', () => {
    assert.deepEqual(parseLeadInput('https://example.com/about from <sam@example.com>'), { url: 'https://example.com/about', name: null, email: 'sam@example.com' })
  })
  test('an address with " from " in its path', () => {
    assert.deepEqual(parseLeadInput('https://example.com/a from b from Sam <sam@example.com>'), { url: 'https://example.com/a from b', name: 'Sam', email: 'sam@example.com' })
  })
  test('a line cut off at the cap keeps the whole input as the address', () => {
    assert.deepEqual(parseLeadInput('https://example.com/ from Sam <sam@exa'), { url: 'https://example.com/ from Sam <sam@exa', name: null, email: null })
  })
})
