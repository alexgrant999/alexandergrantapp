import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { landingVideoSlug } from '@/components/landing/videos'

describe('landingVideoSlug', () => {
  const ai = '/ai-consulting-for-small-business'

  test('follows the keywords the ads run on', () => {
    assert.equal(landingVideoSlug(ai, 'ai consultant for small business'), 'ai-consultant')
    assert.equal(landingVideoSlug(ai, 'ai automation agency for small business'), 'ai-automation')
    assert.equal(landingVideoSlug(ai, 'custom ai agents for business'), 'ai-agents')
  })

  test('falls back to the page’s first video, and to nothing on a page without one', () => {
    assert.equal(landingVideoSlug(ai), 'ai-consultant')
    assert.equal(landingVideoSlug('/custom-crm-for-small-business', 'anything'), 'custom-crm')
    assert.equal(landingVideoSlug('/somewhere-else'), undefined)
  })
})
