import { afterEach, beforeEach, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { assertOperationsAllowed, GoogleAdsError, mutateBody, type GoogleAdsMutateService, type GoogleAdsOperation, type GoogleAdsRow } from '@/lib/services/google-ads'
import { applyAdsEdit, editErrorMessage, hostAllowed, hostsInUse, keywordWords, negativeBlocks, previewAdsEdit } from '@/lib/services/ads-edit'
import { adGroupTakesKeywords, adUrlEditable } from '@/lib/services/ads-report'
import { adsEditConfirmationSchema, adsEditSchema, adsFinalUrlSchema, adsKeywordTextSchema } from '@/lib/validators/ads'
import type { AdsEdit } from '@/types/ads'

const CID = '5605819790'
const AD_GROUP = '204299130844'
const KEYWORD_ID = '2011492965'
const AD_ID = '833778365754'
/** The confirmation for an edit whose preview had nothing before it and asked for no word. */
const UNCHANGED = { before: null, word: null }

describe('adsEditSchema', () => {
  const valid: AdsEdit[] = [
    { kind: 'addKeyword', adGroupId: AD_GROUP, text: 'class booking software', matchType: 'EXACT' },
    { kind: 'replaceKeyword', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, text: 'class booking system', matchType: 'PHRASE' },
    { kind: 'setKeywordStatus', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, status: 'PAUSED' },
    { kind: 'removeKeyword', adGroupId: AD_GROUP, keywordId: KEYWORD_ID },
    { kind: 'addNegative', scope: 'campaign', scopeId: '24594727086', text: 'free', matchType: 'BROAD' },
    { kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: AD_ID, finalUrl: 'https://alexandergrant.app/dance-studio-software' },
    { kind: 'setCampaignStatus', campaignId: '24594727086', status: 'ENABLED' },
    { kind: 'setAdGroupStatus', adGroupId: AD_GROUP, status: 'PAUSED' },
    { kind: 'setCampaignBudget', campaignId: '24594727086', dailyBudget: 27.5 },
  ]

  test('every kind of edit parses to itself', () => {
    for (const edit of valid) assert.deepEqual(adsEditSchema.parse(edit), edit, edit.kind)
  })

  test('there is no kind beyond the nine', () => {
    for (const kind of ['setBudget', 'removeCampaign', 'removeAdGroup', 'removeAd', 'setBid', 'mutate', '']) {
      assert.equal(adsEditSchema.safeParse({ kind, adGroupId: AD_GROUP, campaignId: '1', status: 'PAUSED', amount: 100 }).success, false, kind)
    }
  })

  test('ids are digits and nothing else', () => {
    for (const bad of ['', 'abc', '12 34', '12~34', "1' OR '1'='1", '1; DROP', '-5', '1.5', '１２３', 'customers/1/adGroups/2', '9'.repeat(21), 12345, null]) {
      assert.equal(adsEditSchema.safeParse({ kind: 'removeKeyword', adGroupId: bad, keywordId: KEYWORD_ID }).success, false, `adGroupId ${String(bad)}`)
      assert.equal(adsEditSchema.safeParse({ kind: 'removeKeyword', adGroupId: AD_GROUP, keywordId: bad }).success, false, `keywordId ${String(bad)}`)
      assert.equal(adsEditSchema.safeParse({ kind: 'addNegative', scope: 'adGroup', scopeId: bad, text: 'free', matchType: 'EXACT' }).success, false, `scopeId ${String(bad)}`)
      assert.equal(adsEditSchema.safeParse({ kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: bad, finalUrl: 'https://alexandergrant.app/' }).success, false, `adId ${String(bad)}`)
    }
  })

  test('extra fields are refused, so nothing rides along with an edit', () => {
    assert.equal(adsEditSchema.safeParse({ ...valid[0], customerId: '8018971884' }).success, false)
    assert.equal(adsEditSchema.safeParse({ ...valid[2], cpcBidMicros: 1 }).success, false)
    assert.equal(adsEditSchema.safeParse({ ...valid[3], validateOnly: true }).success, false)
  })

  test('a keyword can only be enabled or paused, never removed through status', () => {
    for (const status of ['REMOVED', 'enabled', '', undefined]) assert.equal(adsEditSchema.safeParse({ ...valid[2], status }).success, false, String(status))
  })

  test('a campaign and an ad group can only be switched on or paused, never removed', () => {
    for (const status of ['REMOVED', 'paused', '', undefined]) {
      assert.equal(adsEditSchema.safeParse({ ...valid[6], status }).success, false, String(status))
      assert.equal(adsEditSchema.safeParse({ ...valid[7], status }).success, false, String(status))
    }
  })

  test('a budget is a positive amount to the cent, and nothing else rides along', () => {
    for (const ok of [1, 0.01, 42.41, 250, 100000]) assert.equal(adsEditSchema.safeParse({ ...valid[8], dailyBudget: ok }).success, true, String(ok))
    for (const bad of [0, -5, 10.001, 100000.01, Number.NaN, Number.POSITIVE_INFINITY, '25', null, undefined]) assert.equal(adsEditSchema.safeParse({ ...valid[8], dailyBudget: bad }).success, false, String(bad))
    assert.equal(adsEditSchema.safeParse({ ...valid[8], amountMicros: '1' }).success, false)
    assert.equal(adsEditSchema.safeParse({ ...valid[8], period: 'CUSTOM_PERIOD' }).success, false)
  })

  test('a confirmation is the before text and the word, and nothing else', () => {
    assert.deepEqual(adsEditConfirmationSchema.parse({ before: null, word: null }), { before: null, word: null })
    assert.deepEqual(adsEditConfirmationSchema.parse({ before: 'Paused, $5.00 a day', word: 'Playday' }), { before: 'Paused, $5.00 a day', word: 'Playday' })
    for (const bad of [undefined, null, {}, { before: null }, { before: 1, word: null }, { before: null, word: null, skip: true }, { before: null, word: 'x'.repeat(41) }]) assert.equal(adsEditConfirmationSchema.safeParse(bad).success, false, JSON.stringify(bad))
  })

  test('match type and scope are from their lists', () => {
    assert.equal(adsEditSchema.safeParse({ ...valid[0], matchType: 'exact' }).success, false)
    assert.equal(adsEditSchema.safeParse({ ...valid[4], scope: 'account' }).success, false)
  })
})

describe('keyword text', () => {
  test('is trimmed and its spaces are collapsed', () => {
    assert.equal(adsKeywordTextSchema.parse('  class   booking\tsoftware '), 'class booking software')
    assert.equal(adsKeywordTextSchema.parse('line\nbreak'), 'line break')
  })

  test('letters in any language, digits and the few symbols Google keeps', () => {
    for (const ok of ['a', 'c++ developer', 'kids & parents', "children's camp", 'ages 3-5', 'café réservation', 'node.js', 'c# course', 'a/b testing', '教室 予約', '24/7 booking', 'x'.repeat(80), 'one two three four five six seven eight nine ten']) {
      assert.equal(adsKeywordTextSchema.safeParse(ok).success, true, ok)
    }
  })

  test('refuses what Google refuses or reads as syntax', () => {
    const bad = ['', '   ', 'free!', 'me@home', '50% off', 'a, b', 'wild*card', '"quoted"', '[exact]', 'a=b', 'a;b', 'a~b', 'what?', '<b>', 'a|b', 'a\\b', '(camp)', '{keyword}', 'a^b', 'tab`s', '-negative', '...', '& - .', `nul${String.fromCharCode(0)}byte`]
    for (const text of bad) assert.equal(adsKeywordTextSchema.safeParse(text).success, false, JSON.stringify(text))
  })

  test('at most 80 characters and 10 words', () => {
    assert.equal(adsKeywordTextSchema.safeParse('x'.repeat(81)).success, false)
    assert.equal(adsKeywordTextSchema.safeParse('one two three four five six seven eight nine ten eleven').success, false)
  })

  test('not a string, not a keyword', () => {
    for (const bad of [undefined, null, 5, ['a'], {}]) assert.equal(adsKeywordTextSchema.safeParse(bad).success, false)
  })
})

describe('final URL shape', () => {
  test('plain https addresses pass', () => {
    for (const ok of ['https://alexandergrant.app/', 'https://alexandergrant.app/dance-studio-software', 'https://www.playday.com/camp/school-year?ref=1']) {
      assert.equal(adsFinalUrlSchema.safeParse(ok).success, true, ok)
    }
  })

  test('anything else does not', () => {
    const bad = [
      'http://alexandergrant.app/',
      '//alexandergrant.app/',
      'alexandergrant.app/page',
      'javascript:alert(1)',
      'https://user:pass@alexandergrant.app/',
      'https://alexandergrant.app@evil.example/',
      'https://alexandergrant.app:8443/',
      'https://alexandergrant.app/#top',
      'https://alexandergrant.app/{lpurl}',
      'https://alexandergrant.app/a b',
      'https://localhost/',
      `https://alexandergrant.app/${'a'.repeat(2000)}`,
      '',
    ]
    for (const url of bad) assert.equal(adsFinalUrlSchema.safeParse(url).success, false, url.slice(0, 60))
  })
})

describe('host rule', () => {
  test('the host has to match exactly', () => {
    const ours = new Set(['alexandergrant.app'])
    assert.equal(hostAllowed('https://alexandergrant.app/book', ours), true)
    assert.equal(hostAllowed('https://ALEXANDERGRANT.app/book', ours), true)
    for (const url of ['https://www.alexandergrant.app/', 'https://alexandergrant.app.evil.example/', 'https://evil.example/alexandergrant.app', 'https://xalexandergrant.app/', 'https://alexandergrant.app@evil.example/', 'not a url']) {
      assert.equal(hostAllowed(url, ours), false, url)
    }
    assert.equal(hostAllowed('https://alexandergrant.app/', new Set()), false)
  })

  test('a client account may use only the hosts its ads already use', () => {
    const rows: GoogleAdsRow[] = [
      { adGroupAd: { ad: { finalUrls: ['https://www.playday.com/camp', 'https://www.playday.com/'] } } },
      { adGroupAd: { ad: { finalUrls: ['http://insecure.example/'] } } },
      { adGroupAd: { ad: { finalUrls: ['nonsense'] } } },
      { adGroupAd: { ad: {} } },
      {},
    ]
    assert.deepEqual([...hostsInUse(rows)], ['www.playday.com'])
  })
})

describe('negativeBlocks', () => {
  const cases: [string, 'EXACT' | 'PHRASE' | 'BROAD', string, boolean][] = [
    ['class booking', 'PHRASE', 'class booking software', true],
    ['class booking', 'PHRASE', 'booking class software', false],
    ['class booking', 'PHRASE', 'online class booking', true],
    ['class booking', 'BROAD', 'booking software for a class', true],
    ['class booking', 'BROAD', 'booking software', false],
    ['class booking', 'EXACT', 'class booking', true],
    ['Class Booking', 'EXACT', 'class booking', true],
    ['class booking', 'EXACT', 'class booking software', false],
    ['class', 'PHRASE', 'classes for kids', false],
    ['free', 'BROAD', 'free trial software', true],
    ['', 'BROAD', 'anything', false],
    ['a b c d', 'PHRASE', 'a b c', false],
  ]
  for (const [negative, matchType, keyword, expected] of cases) {
    test(`${matchType.toLowerCase()} "${negative}" against "${keyword}"`, () => {
      assert.equal(negativeBlocks({ text: negative, matchType }, keyword), expected)
    })
  }
})

describe('the mutate lock', () => {
  const criterion = `customers/${CID}/adGroupCriteria/${AD_GROUP}~${KEYWORD_ID}`
  const adGroup = `customers/${CID}/adGroups/${AD_GROUP}`
  const keyword = { text: 'class booking', matchType: 'EXACT' as const }
  const refused = (service: GoogleAdsMutateService, ops: GoogleAdsOperation[], customer = CID) => assert.throws(() => assertOperationsAllowed(customer, service, ops), GoogleAdsError)

  test('the shapes ads-edit sends are allowed', () => {
    assertOperationsAllowed(CID, 'adGroupCriteria', [{ create: { adGroup, status: 'ENABLED', keyword } }])
    assertOperationsAllowed(CID, 'adGroupCriteria', [{ create: { adGroup, negative: true, keyword } }])
    assertOperationsAllowed(CID, 'adGroupCriteria', [{ update: { resourceName: criterion, status: 'PAUSED' }, updateMask: 'status' }])
    assertOperationsAllowed(CID, 'adGroupCriteria', [{ remove: criterion }])
    assertOperationsAllowed(CID, 'adGroupCriteria', [{ remove: criterion }, { create: { adGroup, status: 'ENABLED', keyword } }])
    assertOperationsAllowed(CID, 'campaignCriteria', [{ create: { campaign: `customers/${CID}/campaigns/24594727086`, negative: true, keyword } }])
    assertOperationsAllowed(CID, 'ads', [{ update: { resourceName: `customers/${CID}/ads/${AD_ID}`, finalUrls: ['https://alexandergrant.app/'] }, updateMask: 'final_urls' }])
  })

  test('a resource under another customer is refused', () => {
    refused('adGroupCriteria', [{ remove: criterion }], '8018971884')
    refused('adGroupCriteria', [{ create: { adGroup, status: 'ENABLED', keyword } }], '8018971884')
    refused('ads', [{ update: { resourceName: `customers/${CID}/ads/${AD_ID}`, finalUrls: ['https://alexandergrant.app/'] }, updateMask: 'final_urls' }], '8018971884')
  })

  test('no removing ads or campaign criteria, no status on ads, no operation on the wrong service', () => {
    refused('ads', [{ remove: `customers/${CID}/ads/${AD_ID}` }])
    refused('campaignCriteria', [{ remove: `customers/${CID}/campaignCriteria/1~2` }])
    refused('ads', [{ update: { resourceName: `customers/${CID}/ads/${AD_ID}`, status: 'PAUSED' }, updateMask: 'status' }])
    refused('adGroupCriteria', [{ update: { resourceName: criterion, finalUrls: ['https://alexandergrant.app/'] }, updateMask: 'final_urls' }])
    refused('campaignCriteria', [{ create: { adGroup, negative: true, keyword } }])
    refused('adGroupCriteria', [{ create: { campaign: `customers/${CID}/campaigns/1`, negative: true, keyword } }])
  })

  test('resource names that are not exactly the expected shape are refused', () => {
    for (const name of [`customers/${CID}/campaigns/24594727086`, `customers/${CID}/campaignBudgets/1`, `customers/${CID}/adGroups/${AD_GROUP}`, `${criterion}/extra`, `customers/${CID}/adGroupCriteria/abc~1`, `${criterion}' OR 1=1`]) {
      refused('adGroupCriteria', [{ remove: name }])
      refused('adGroupCriteria', [{ update: { resourceName: name, status: 'PAUSED' }, updateMask: 'status' }])
    }
    refused('adGroupCriteria', [{ create: { adGroup: `customers/${CID}/campaignBudgets/1`, status: 'ENABLED', keyword } }])
  })

  const campaign = `customers/${CID}/campaigns/24594727086`
  const budget = `customers/${CID}/campaignBudgets/16156114294`

  test('a campaign and an ad group take a status, a budget takes an amount, one at a time', () => {
    assertOperationsAllowed(CID, 'campaigns', [{ update: { resourceName: campaign, status: 'PAUSED' }, updateMask: 'status' }])
    assertOperationsAllowed(CID, 'adGroups', [{ update: { resourceName: adGroup, status: 'ENABLED' }, updateMask: 'status' }])
    assertOperationsAllowed(CID, 'campaignBudgets', [{ update: { resourceName: budget, amountMicros: '27500000' }, updateMask: 'amount_micros' }])
    refused('campaigns', [{ update: { resourceName: campaign, status: 'PAUSED' }, updateMask: 'status' }], '8018971884')
    refused('campaigns', [
      { update: { resourceName: campaign, status: 'PAUSED' }, updateMask: 'status' },
      { update: { resourceName: campaign, status: 'ENABLED' }, updateMask: 'status' },
    ])
  })

  test('nothing is removed or created there, no other field is touched, and each name fits its service', () => {
    refused('campaigns', [{ remove: campaign }])
    refused('adGroups', [{ remove: adGroup }])
    refused('campaignBudgets', [{ remove: budget }])
    refused('campaigns', [{ create: { campaign, negative: true, keyword } }])
    refused('adGroups', [{ create: { adGroup, status: 'ENABLED', keyword } }])
    refused('campaigns', [{ update: { resourceName: campaign, status: 'REMOVED' }, updateMask: 'status' } as unknown as GoogleAdsOperation])
    refused('adGroups', [{ update: { resourceName: adGroup, status: 'REMOVED' }, updateMask: 'status' } as unknown as GoogleAdsOperation])
    refused('campaigns', [{ update: { resourceName: campaign, status: 'PAUSED', name: 'x' }, updateMask: 'status' } as unknown as GoogleAdsOperation])
    refused('campaigns', [{ update: { resourceName: campaign, status: 'PAUSED' }, updateMask: 'status,name' } as unknown as GoogleAdsOperation])
    refused('campaigns', [{ update: { resourceName: campaign, amountMicros: '1000000' }, updateMask: 'amount_micros' }])
    refused('campaignBudgets', [{ update: { resourceName: budget, status: 'PAUSED' }, updateMask: 'status' }])
    refused('campaigns', [{ update: { resourceName: adGroup, status: 'PAUSED' }, updateMask: 'status' }])
    refused('adGroups', [{ update: { resourceName: campaign, status: 'PAUSED' }, updateMask: 'status' }])
    refused('campaignBudgets', [{ update: { resourceName: campaign, amountMicros: '1000000' }, updateMask: 'amount_micros' }])
    for (const amountMicros of ['0', '-1', '1.5', '', '1e9', ' 5', '9'.repeat(16)]) refused('campaignBudgets', [{ update: { resourceName: budget, amountMicros }, updateMask: 'amount_micros' }])
    refused('campaignBudgets', [{ update: { resourceName: budget, amountMicros: 27500000 }, updateMask: 'amount_micros' } as unknown as GoogleAdsOperation])
    refused('campaignBudgets', [{ update: { resourceName: budget, amountMicros: '1', period: 'CUSTOM_PERIOD' }, updateMask: 'amount_micros' } as unknown as GoogleAdsOperation])
  })

  test('nothing empty and nothing longer than a replace', () => {
    refused('adGroupCriteria', [])
    refused('adGroupCriteria', [{ remove: criterion }, { remove: criterion }, { remove: criterion }])
  })

  test('partial failure is always off', () => {
    assert.deepEqual(mutateBody([{ remove: criterion }], true), { operations: [{ remove: criterion }], partialFailure: false, validateOnly: true })
    assert.equal(mutateBody([{ remove: criterion }], false).validateOnly, false)
  })
})

describe('words', () => {
  test('a keyword in plain words', () => {
    assert.equal(keywordWords({ text: 'class booking software', matchType: 'EXACT' }), 'exact "class booking software"')
  })

  test('a refusal from Google becomes a sentence of ours, never its own', () => {
    assert.equal(editErrorMessage(new GoogleAdsError('failed', ['policyViolationError.POLICY_ERROR'])), 'Google says this breaks one of its ad policies, so it was not made')
    assert.equal(editErrorMessage(new GoogleAdsError('failed', ['criterionError.KEYWORD_HAS_INVALID_CHARS'])), 'Google does not accept that keyword text')
    assert.equal(editErrorMessage(new GoogleAdsError('failed', ['urlFieldError.INVALID_FINAL_URL'])), 'Google does not accept that landing page for this ad')
    assert.equal(editErrorMessage(new GoogleAdsError('failed', ['somethingNew.CODE'])), 'Google Ads could not be read just now, try again in a few minutes')
    assert.equal(editErrorMessage(new GoogleAdsError('quota', ['quotaError.RESOURCE_EXHAUSTED'])), 'Google Ads has had its daily limit of requests, try again later')
    assert.equal(editErrorMessage(new GoogleAdsError('not_connected')), 'Google Ads is not connected')
    assert.equal(editErrorMessage(new Error('Keyword text "x" violates policy at customers/123')), 'Google Ads could not be read just now, try again in a few minutes')
  })
})

/** A stand-in for Google: answers the token exchange, GAQL reads and mutates, and records every mutate body. */
function fakeGoogle(options: { adGroupType?: string; adType?: string; keywordStatus?: string; mutateStatus?: number; finalUrl?: string; afterApply?: boolean } = {}) {
  const mutates: { url: string; body: { operations: unknown[]; partialFailure: boolean; validateOnly: boolean } }[] = []
  const queries: string[] = []
  let applied = false
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const criterion = (criterionId: string, text: string, matchType: string, negative: boolean, status: string): GoogleAdsRow => ({ adGroupCriterion: { criterionId, keyword: { text, matchType }, negative, status } })

  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input)
    if (url === 'https://oauth2.googleapis.com/token') return json({ access_token: 'test-access-token', expires_in: 3600 })
    assert.ok(url.startsWith('https://googleads.googleapis.com/v25/customers/'), url)
    const body = JSON.parse(String(init?.body)) as { query?: string; operations?: unknown[]; partialFailure?: boolean; validateOnly?: boolean }

    if (url.endsWith(':mutate')) {
      mutates.push({ url, body: body as (typeof mutates)[number]['body'] })
      if (options.mutateStatus) return json({ error: { status: 'INVALID_ARGUMENT', message: 'The keyword text "secret detail" is not allowed', details: [{ errors: [{ errorCode: { policyViolationError: 'POLICY_ERROR' }, message: 'secret detail' }] }] } }, options.mutateStatus)
      if (body.validateOnly) return json({})
      applied = true
      return json({ results: (body.operations ?? []).map((_, i) => ({ resourceName: `customers/${CID}/adGroupCriteria/${AD_GROUP}~${i === 0 && (body.operations ?? []).length === 2 ? KEYWORD_ID : '777'}` })) })
    }

    const query = body.query ?? ''
    queries.push(query)
    let rows: GoogleAdsRow[] = []
    if (/FROM ad_group WHERE ad_group\.id = 204299130844$/.test(query)) rows = [{ adGroup: { id: AD_GROUP, name: 'T2 studio booking software', status: 'ENABLED', type: options.adGroupType ?? 'SEARCH_STANDARD' }, campaign: { name: 'AG Software, US', status: 'ENABLED' } }]
    else if (query.includes(`resource_name = 'customers/${CID}/adGroupCriteria/${AD_GROUP}~777'`)) rows = options.afterApply === false ? [] : [criterion('777', 'pottery class booking', 'EXACT', false, 'ENABLED')]
    else if (query.includes(`resource_name = 'customers/${CID}/adGroupCriteria/${AD_GROUP}~${KEYWORD_ID}'`)) rows = [criterion(KEYWORD_ID, 'class booking software', 'EXACT', false, applied ? 'PAUSED' : 'ENABLED')]
    else if (query.includes('FROM ad_group_criterion WHERE ad_group.id = 204299130844')) {
      rows = [
        criterion(KEYWORD_ID, 'class booking software', 'EXACT', false, options.keywordStatus ?? 'ENABLED'),
        criterion('297102855483', 'class booking software', 'PHRASE', false, 'PAUSED'),
        criterion('555', 'free', 'BROAD', true, 'ENABLED'),
      ]
    } else if (query.includes('FROM ad_group_ad WHERE ad_group_ad.status')) {
      rows = [
        { adGroup: { id: AD_GROUP, name: 'T2 studio booking software', status: 'ENABLED' }, campaign: { status: 'ENABLED' }, adGroupAd: { status: 'ENABLED', ad: { id: AD_ID, type: options.adType ?? 'RESPONSIVE_SEARCH_AD', finalUrls: ['https://alexandergrant.app/custom-booking-software-for-studios'] } } },
        { adGroup: { id: '999', name: 'Other', status: 'ENABLED' }, campaign: { status: 'ENABLED' }, adGroupAd: { status: 'ENABLED', ad: { id: '111', type: 'RESPONSIVE_SEARCH_AD', finalUrls: ['https://other-site.example/'] } } },
      ]
    } else if (query.includes('FROM ad_group_ad WHERE ad_group.id = 204299130844 AND ad_group_ad.ad.id = 833778365754')) rows = [{ adGroupAd: { ad: { id: AD_ID, finalUrls: [options.finalUrl ?? 'https://alexandergrant.app/dance-studio-software'] } } }]
    return json([{ results: rows }])
  }
  return { handler, mutates, queries }
}

describe('preview and apply, against a stand-in for Google', () => {
  const ENV = { GOOGLE_ADS_CLIENT_ID: 'id', GOOGLE_ADS_CLIENT_SECRET: 'secret', GOOGLE_ADS_REFRESH_TOKEN: 'refresh', GOOGLE_ADS_LOGIN_CUSTOMER_ID: '8381544517' }
  let saved: [string, string | undefined][] = []

  beforeEach(() => {
    saved = Object.keys(ENV).map(name => [name, process.env[name]])
    Object.assign(process.env, ENV)
    mock.method(console, 'error', () => {})
    mock.method(console, 'log', () => {})
  })
  afterEach(() => {
    mock.restoreAll()
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })

  const addKeyword: AdsEdit = { kind: 'addKeyword', adGroupId: AD_GROUP, text: 'pottery class booking', matchType: 'EXACT' }

  test('a preview validates with Google and applies nothing', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', google.handler)
    const result = await previewAdsEdit('alexgrant', addKeyword)
    assert.deepEqual(result, { ok: true, data: { summary: 'Add exact "pottery class booking" keyword to T2 studio booking software.', before: null, after: 'exact "pottery class booking"', warnings: [], spendChange: null, confirmWord: null } })
    assert.equal(google.mutates.length, 1)
    assert.equal(google.mutates[0].body.validateOnly, true)
    assert.equal(google.mutates[0].body.partialFailure, false)
    assert.ok(google.mutates[0].url.endsWith(`/customers/${CID}/adGroupCriteria:mutate`))
    assert.deepEqual(google.mutates[0].body.operations, [{ create: { adGroup: `customers/${CID}/adGroups/${AD_GROUP}`, status: 'ENABLED', keyword: { text: 'pottery class booking', matchType: 'EXACT' } } }])
  })

  test('no kind of preview ever sends a real mutate', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', google.handler)
    const edits: AdsEdit[] = [
      addKeyword,
      { kind: 'replaceKeyword', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, text: 'class booking app', matchType: 'EXACT' },
      { kind: 'setKeywordStatus', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, status: 'PAUSED' },
      { kind: 'removeKeyword', adGroupId: AD_GROUP, keywordId: KEYWORD_ID },
      { kind: 'addNegative', scope: 'adGroup', scopeId: AD_GROUP, text: 'cheap', matchType: 'PHRASE' },
      { kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: AD_ID, finalUrl: 'https://alexandergrant.app/dance-studio-software' },
    ]
    for (const edit of edits) assert.equal((await previewAdsEdit('alexgrant', edit)).ok, true, edit.kind)
    assert.equal(google.mutates.length, edits.length)
    assert.ok(google.mutates.every(m => m.body.validateOnly === true && m.body.partialFailure === false))
  })

  test('apply validates, then mutates once, then reads the change back', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', google.handler)
    const result = await applyAdsEdit('alexgrant', addKeyword, UNCHANGED)
    assert.equal(result.ok, true)
    assert.deepEqual(google.mutates.map(m => m.body.validateOnly), [true, false])
    assert.deepEqual(google.mutates[0].body.operations, google.mutates[1].body.operations)
    assert.ok(google.queries.at(-1)?.includes(`resource_name = 'customers/${CID}/adGroupCriteria/${AD_GROUP}~777'`))
    if (result.ok) {
      assert.deepEqual(result.data.warnings, [])
      assert.equal(result.data.verified, true)
      assert.ok(!Number.isNaN(Date.parse(result.data.appliedAt)))
    }
  })

  test('a change that cannot be read back is still reported as made, with a warning and no error', async t => {
    const google = fakeGoogle({ afterApply: false })
    t.mock.method(globalThis, 'fetch', google.handler)
    const result = await applyAdsEdit('alexgrant', addKeyword, UNCHANGED)
    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.data.verified, false)
      assert.match(result.data.warnings.at(-1) ?? '', /^Google accepted the change, but reading it back/)
    }
  })

  test('a receipt is verified only by a read that shows the change, never by a read that failed', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
      if (String(JSON.parse(String(init?.body ?? '{}')).query ?? '').includes('resource_name =')) throw new TypeError('fetch failed')
      return google.handler(input, init)
    })
    const unread = await applyAdsEdit('alexgrant', addKeyword, UNCHANGED)
    assert.ok(unread.ok && unread.data.verified === false)
    assert.equal(google.mutates.filter(m => !m.body.validateOnly).length, 1)

    const wrongPage = fakeGoogle({ finalUrl: 'https://alexandergrant.app/somewhere-else' })
    t.mock.method(globalThis, 'fetch', wrongPage.handler)
    const mismatch = await applyAdsEdit('alexgrant', { kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: AD_ID, finalUrl: 'https://alexandergrant.app/dance-studio-software' }, { before: 'https://alexandergrant.app/custom-booking-software-for-studios', word: null })
    assert.ok(mismatch.ok && mismatch.data.verified === false && mismatch.data.warnings.some(w => w.startsWith('Google accepted the change')))

    t.mock.method(globalThis, 'fetch', fakeGoogle().handler)
    const paused = await applyAdsEdit('alexgrant', { kind: 'setKeywordStatus', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, status: 'PAUSED' }, { before: 'Enabled', word: null })
    assert.ok(paused.ok && paused.data.verified === true)
  })

  test('when Google refuses the validation nothing is applied and its wording stays out of the answer', async t => {
    const google = fakeGoogle({ mutateStatus: 400 })
    t.mock.method(globalThis, 'fetch', google.handler)
    const result = await applyAdsEdit('alexgrant', addKeyword, UNCHANGED)
    assert.deepEqual(result, { ok: false, error: 'Google says this breaks one of its ad policies, so it was not made' })
    assert.deepEqual(google.mutates.map(m => m.body.validateOnly), [true])
  })

  test('a replace is one request: remove the old, add the new, keeping its status', async t => {
    const google = fakeGoogle({ keywordStatus: 'PAUSED' })
    t.mock.method(globalThis, 'fetch', google.handler)
    const result = await previewAdsEdit('alexgrant', { kind: 'replaceKeyword', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, text: 'class booking app', matchType: 'EXACT' })
    assert.equal(result.ok, true)
    assert.deepEqual(google.mutates[0].body.operations, [
      { remove: `customers/${CID}/adGroupCriteria/${AD_GROUP}~${KEYWORD_ID}` },
      { create: { adGroup: `customers/${CID}/adGroups/${AD_GROUP}`, status: 'PAUSED', keyword: { text: 'class booking app', matchType: 'EXACT' } } },
    ])
    if (result.ok) {
      assert.equal(result.data.before, 'exact "class booking software"')
      assert.equal(result.data.after, 'exact "class booking app"')
    }
  })

  test('edits that would change nothing, or that name something not in the account, never reach a mutate', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', google.handler)
    const cases: [AdsEdit, string][] = [
      [{ kind: 'addKeyword', adGroupId: AD_GROUP, text: 'Class Booking Software', matchType: 'EXACT' }, 'That keyword is already in this ad group'],
      [{ kind: 'addKeyword', adGroupId: AD_GROUP, text: 'class booking software', matchType: 'PHRASE' }, 'That keyword is already in this ad group, paused. Enable it instead'],
      [{ kind: 'setKeywordStatus', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, status: 'ENABLED' }, 'That keyword is already enabled'],
      [{ kind: 'setKeywordStatus', adGroupId: AD_GROUP, keywordId: '424242', status: 'PAUSED' }, 'That keyword is not in this ad group any more'],
      [{ kind: 'removeKeyword', adGroupId: AD_GROUP, keywordId: '555' }, 'That keyword is not in this ad group any more'],
      [{ kind: 'removeKeyword', adGroupId: '31337', keywordId: KEYWORD_ID }, 'That ad group is not in this account'],
      [{ kind: 'replaceKeyword', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, text: 'class booking software', matchType: 'EXACT' }, 'That is the keyword as it already stands, so nothing would change'],
      [{ kind: 'addNegative', scope: 'adGroup', scopeId: AD_GROUP, text: 'free', matchType: 'BROAD' }, 'That negative keyword is already on this ad group'],
      [{ kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: '424242', finalUrl: 'https://alexandergrant.app/' }, 'That ad is not in this account any more'],
      [{ kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: AD_ID, finalUrl: 'https://alexandergrant.app/custom-booking-software-for-studios' }, 'That ad already goes to that page'],
      [{ kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: AD_ID, finalUrl: 'https://other-site.example/' }, 'The landing page has to be an https page on alexandergrant.app'],
      [{ kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: AD_ID, finalUrl: 'https://www.alexandergrant.app/' }, 'The landing page has to be an https page on alexandergrant.app'],
    ]
    for (const [edit, error] of cases) {
      assert.deepEqual(await previewAdsEdit('alexgrant', edit), { ok: false, error }, `${edit.kind} preview`)
      assert.deepEqual(await applyAdsEdit('alexgrant', edit, UNCHANGED), { ok: false, error }, `${edit.kind} apply`)
    }
    assert.equal(google.mutates.length, 0)
  })

  test('what the report flags as not editable is refused here by the same rule', async t => {
    const google = fakeGoogle({ adGroupType: 'DEMAND_GEN_VIDEO', adType: 'DEMAND_GEN_VIDEO_RESPONSIVE_AD' })
    t.mock.method(globalThis, 'fetch', google.handler)
    const noKeywords = { ok: false, error: 'This kind of ad group cannot hold keywords' }
    assert.deepEqual(await previewAdsEdit('alexgrant', addKeyword), noKeywords)
    assert.deepEqual(await applyAdsEdit('alexgrant', addKeyword, UNCHANGED), noKeywords)
    assert.deepEqual(await previewAdsEdit('alexgrant', { kind: 'addNegative', scope: 'adGroup', scopeId: AD_GROUP, text: 'cheap', matchType: 'PHRASE' }), noKeywords)
    assert.deepEqual(await previewAdsEdit('alexgrant', { kind: 'replaceKeyword', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, text: 'class booking app', matchType: 'EXACT' }), noKeywords)
    assert.deepEqual(await previewAdsEdit('alexgrant', { kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: AD_ID, finalUrl: 'https://alexandergrant.app/dance-studio-software' }), { ok: false, error: 'Only search ads can have their landing page changed here' })
    assert.equal(google.mutates.length, 0)
    for (const type of ['SEARCH_STANDARD']) assert.equal(adGroupTakesKeywords(type), true)
    for (const type of ['DEMAND_GEN_VIDEO', 'SMART_CAMPAIGN_ADS', 'SEARCH_DYNAMIC_ADS', 'DISPLAY_STANDARD', 'UNKNOWN', undefined]) assert.equal(adGroupTakesKeywords(type), false, String(type))
    assert.equal(adUrlEditable('RESPONSIVE_SEARCH_AD'), true)
    for (const type of ['DEMAND_GEN_VIDEO_RESPONSIVE_AD', 'DEMAND_GEN_MULTI_ASSET_AD', 'SMART_CAMPAIGN_AD', 'EXPANDED_TEXT_AD', undefined]) assert.equal(adUrlEditable(type), false, String(type))
  })

  test('a client account refuses a negative that would block its own keywords, before Google is asked anything', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', google.handler)
    const edit = { kind: 'addNegative', scope: 'adGroup', scopeId: AD_GROUP, text: 'class booking', matchType: 'PHRASE' } as const
    const refused = { ok: false, error: 'Not added. It would block Playday\'s own keywords in this ad group: "class booking software"' }
    assert.deepEqual(await previewAdsEdit('playday', edit), refused)
    assert.deepEqual(await applyAdsEdit('playday', edit, UNCHANGED), refused)
    assert.equal(google.mutates.length, 0)
    const harmless = await previewAdsEdit('playday', { ...edit, text: 'free' })
    assert.equal(harmless.ok, true)
  })

  test('warnings: a negative that blocks own keywords, a keyword a negative blocks, and the review after a landing page change', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', google.handler)
    const negative = await previewAdsEdit('alexgrant', { kind: 'addNegative', scope: 'adGroup', scopeId: AD_GROUP, text: 'class booking', matchType: 'PHRASE' })
    assert.deepEqual(negative.ok && negative.data.warnings, ['This would block keywords of your own in this ad group: "class booking software"'])
    const blocked = await previewAdsEdit('alexgrant', { kind: 'addKeyword', adGroupId: AD_GROUP, text: 'free class booking', matchType: 'BROAD' })
    assert.deepEqual(blocked.ok && blocked.data.warnings, ['A negative keyword in this ad group would block it: "free"', 'Broad match shows for loosely related searches and can spend quickly'])
    const url = await previewAdsEdit('alexgrant', { kind: 'setAdFinalUrl', adGroupId: AD_GROUP, adId: AD_ID, finalUrl: 'https://alexandergrant.app/dance-studio-software' })
    assert.deepEqual(url.ok && url.data.warnings, ['Google will review this ad again, and it stops showing until the review is done', 'It is the only enabled ad in its ad group, so the ad group shows nothing during the review'])
  })

  test('input that skipped the schema is refused here too, before any request', async t => {
    const google = fakeGoogle()
    const fetchMock = t.mock.method(globalThis, 'fetch', google.handler)
    const smuggled = [
      { kind: 'removeKeyword', adGroupId: `${AD_GROUP} OR ad_group.id > 0`, keywordId: KEYWORD_ID },
      { kind: 'addKeyword', adGroupId: AD_GROUP, text: "x' OR '1'='1", matchType: 'EXACT' },
      { kind: 'setCampaignStatus', campaignId: '24594727086', status: 'REMOVED' },
      { kind: 'setAdGroupStatus', adGroupId: `${AD_GROUP} OR 1=1`, status: 'PAUSED' },
      { kind: 'setCampaignBudget', campaignId: '24594727086', dailyBudget: '25' },
      { kind: 'setCampaignBudget', campaignId: '24594727086', dailyBudget: 25, budgetId: '1' },
      { kind: 'setKeywordStatus', adGroupId: AD_GROUP, keywordId: KEYWORD_ID, status: 'REMOVED' },
    ] as unknown as AdsEdit[]
    for (const edit of smuggled) {
      assert.deepEqual(await previewAdsEdit('alexgrant', edit), { ok: false, error: 'That change could not be read' })
      assert.deepEqual(await applyAdsEdit('alexgrant', edit, UNCHANGED), { ok: false, error: 'That change could not be read' })
    }
    assert.equal(fetchMock.mock.callCount(), 0)
  })

  test('an unknown account key reaches nothing, and a customer id is not a key', async t => {
    const fetchMock = t.mock.method(globalThis, 'fetch', fakeGoogle().handler)
    for (const key of ['nobody', '8018971884', CID, '', '__proto__']) {
      assert.deepEqual(await applyAdsEdit(key, addKeyword, UNCHANGED), { ok: false, error: 'Unknown account' }, key)
    }
    assert.equal(fetchMock.mock.callCount(), 0)
  })

  test('when the real mutate gets no answer the outcome is reported as unknown, not as a failed read', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).endsWith(':mutate') && !JSON.parse(String(init?.body)).validateOnly) throw new TypeError('fetch failed')
      return google.handler(input, init)
    })
    const result = await applyAdsEdit('alexgrant', addKeyword, UNCHANGED)
    assert.deepEqual(result, { ok: false, error: 'Google did not answer, so this change may or may not have gone through. Look at the Changes tab in a few minutes before trying again' })
  })

  test('without credentials an edit says not connected and sends nothing', async t => {
    delete process.env.GOOGLE_ADS_REFRESH_TOKEN
    const fetchMock = t.mock.method(globalThis, 'fetch', fakeGoogle().handler)
    assert.deepEqual(await applyAdsEdit('alexgrant', addKeyword, UNCHANGED), { ok: false, error: 'Google Ads is not connected' })
    assert.equal(fetchMock.mock.callCount(), 0)
  })

  test('two applies to one account at once: the second is turned away', async t => {
    const google = fakeGoogle()
    t.mock.method(globalThis, 'fetch', google.handler)
    const [first, second] = await Promise.all([applyAdsEdit('alexgrant', addKeyword, UNCHANGED), applyAdsEdit('alexgrant', addKeyword, UNCHANGED)])
    assert.equal(first.ok, true)
    assert.deepEqual(second, { ok: false, error: 'Another change to this account is still going through. Try again in a moment' })
    assert.equal(google.mutates.filter(m => !m.body.validateOnly).length, 1)
  })
})
