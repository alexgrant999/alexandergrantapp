import { afterEach, beforeEach, describe, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import type { GoogleAdsRow } from '@/lib/services/google-ads'
import { applyAdsEdit, dailySpendMicros, previewAdsEdit } from '@/lib/services/ads-edit'
import { budgetEditable, findAdsAccount, mapCampaign } from '@/lib/services/ads-report'
import type { AdsEdit, AdsEditConfirmation } from '@/types/ads'

// The three edits that change what an account may spend: a campaign's status, an ad group's status
// and a campaign's daily budget. Playday is a client's account, so it has a word and a ceiling.

const PLAYDAY = '8018971884'
const ALEX = '5605819790'
const STALE = { ok: false, error: 'This changed since you checked it. Check it again.' }

const campaign = (id: string, status: string, budgetId: string, units: number, extra: { campaign?: GoogleAdsRow['campaign']; budget?: GoogleAdsRow['campaignBudget'] } = {}, customerId = PLAYDAY): GoogleAdsRow => ({
  campaign: { id, name: `Campaign ${id}`, status, primaryStatus: status === 'ENABLED' ? 'ELIGIBLE' : status, ...extra.campaign },
  campaignBudget: { resourceName: `customers/${customerId}/campaignBudgets/${budgetId}`, amountMicros: String(Math.round(units * 1_000_000)), period: 'DAILY', explicitlyShared: false, referenceCount: '1', ...extra.budget },
})

/** Playday as it stands: two campaigns on, adding up to exactly its ceiling of 42.41 a day, and the rest off. */
function playdayCampaigns(): GoogleAdsRow[] {
  return [
    campaign('101', 'ENABLED', '1', 30),
    campaign('102', 'ENABLED', '2', 12.41),
    campaign('103', 'PAUSED', '3', 5),
    campaign('104', 'PAUSED', '4', 20, { budget: { explicitlyShared: true, referenceCount: '2' } }),
    campaign('105', 'PAUSED', '4', 20, { budget: { explicitlyShared: true, referenceCount: '2' } }),
    campaign('106', 'REMOVED', '6', 50, { budget: { referenceCount: '0' } }),
    campaign('107', 'PAUSED', '7', 1, { campaign: { endDateTime: '2025-04-07 23:59:59' } }),
    campaign('108', 'PAUSED', '8', 900, { budget: { period: 'CUSTOM_PERIOD' } }),
  ]
}

const adGroup = (id: string, status: string, campaignStatus = 'ENABLED'): GoogleAdsRow => ({ adGroup: { id, name: `Group ${id}`, status }, campaign: { id: '101', name: 'Campaign 101', status: campaignStatus } })

/**
 * A stand-in for one Google Ads account that remembers: a real mutate changes its rows, so the read
 * back afterwards shows what was applied. Every mutate body is recorded.
 */
function fakeAccount(campaigns: GoogleAdsRow[], adGroups: GoogleAdsRow[] = [], options: { forgetful?: boolean } = {}) {
  const mutates: { url: string; body: { operations: { update: Record<string, string>; updateMask: string }[]; partialFailure: boolean; validateOnly: boolean } }[] = []
  const queries: string[] = []
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input)
    if (url === 'https://oauth2.googleapis.com/token') return json({ access_token: 'test-access-token', expires_in: 3600 })
    assert.ok(url.startsWith('https://googleads.googleapis.com/v25/customers/'), url)
    const body = JSON.parse(String(init?.body))
    if (url.endsWith(':mutate')) {
      mutates.push({ url, body })
      if (body.validateOnly) return json({})
      const { update } = mutates.at(-1)!.body.operations[0]
      const [, kind, id] = update.resourceName.match(/\/(campaigns|adGroups|campaignBudgets)\/(\d+)$/) ?? []
      if (!options.forgetful) {
        for (const row of campaigns) {
          if (kind === 'campaigns' && row.campaign?.id === id) row.campaign.status = update.status
          if (kind === 'campaignBudgets' && row.campaignBudget?.resourceName?.endsWith(`/${id}`)) row.campaignBudget.amountMicros = update.amountMicros
        }
        for (const row of adGroups) if (kind === 'adGroups' && row.adGroup?.id === id) row.adGroup.status = update.status
      }
      return json({ results: [{ resourceName: update.resourceName }] })
    }
    const query: string = body.query
    queries.push(query)
    const one = query.match(/ WHERE (campaign|ad_group|campaign_budget)\.id = (\d+)$/)
    let rows: GoogleAdsRow[] = campaigns
    if (one?.[1] === 'campaign') rows = campaigns.filter(row => row.campaign?.id === one[2])
    if (one?.[1] === 'ad_group') rows = adGroups.filter(row => row.adGroup?.id === one[2])
    if (one?.[1] === 'campaign_budget') rows = campaigns.filter(row => row.campaignBudget?.resourceName?.endsWith(`/${one[2]}`)).slice(0, 1)
    return json([{ results: rows }])
  }
  return { handler, mutates, queries, real: () => mutates.filter(m => !m.body.validateOnly) }
}

describe('what an account may spend in a day', () => {
  test('the daily budgets of the switched-on campaigns, a shared budget counted once', () => {
    assert.equal(dailySpendMicros(playdayCampaigns()), 42_410_000)
    assert.equal(dailySpendMicros(playdayCampaigns(), { campaignId: '103', status: 'ENABLED' }), 47_410_000)
    assert.equal(dailySpendMicros(playdayCampaigns(), { campaignId: '101', status: 'PAUSED' }), 12_410_000)
    assert.equal(dailySpendMicros(playdayCampaigns(), { campaignId: '101', amountMicros: 20_000_000 }), 32_410_000)
    assert.equal(dailySpendMicros(playdayCampaigns(), { campaignId: '103', amountMicros: 40_000_000 }), 42_410_000, 'a paused campaign spends nothing whatever its budget')
    const bothShared = playdayCampaigns().map(row => (row.campaign?.id === '104' || row.campaign?.id === '105' ? { ...row, campaign: { ...row.campaign, status: 'ENABLED' } } : row))
    assert.equal(dailySpendMicros(bothShared), 62_410_000)
    assert.equal(dailySpendMicros(playdayCampaigns(), { campaignId: '108', status: 'ENABLED' }), 42_410_000, 'a budget that is not daily is not in the daily figure')
  })
})

describe('budgetEditable', () => {
  const budget = { resourceName: 'customers/1/campaignBudgets/2', amountMicros: '25000000', period: 'DAILY', explicitlyShared: false, referenceCount: '1' }

  test('true only for a daily budget that one campaign uses and Google says is not shared', () => {
    assert.equal(budgetEditable(budget), true)
    assert.equal(mapCampaign({ campaignBudget: budget }).budgetEditable, true)
    const not: GoogleAdsRow['campaignBudget'][] = [
      { ...budget, explicitlyShared: true },
      { ...budget, referenceCount: '2' },
      { ...budget, referenceCount: '0' },
      { ...budget, period: 'CUSTOM_PERIOD' },
      { ...budget, explicitlyShared: undefined },
      { ...budget, referenceCount: undefined },
      { ...budget, amountMicros: undefined },
      {},
      undefined,
    ]
    for (const other of not) assert.equal(budgetEditable(other), false, JSON.stringify(other))
    assert.equal(mapCampaign({}).budgetEditable, false)
  })
})

describe('campaign, ad group and budget changes, against a stand-in for Google', () => {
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

  function use(campaigns: GoogleAdsRow[], adGroups: GoogleAdsRow[] = [], options: { forgetful?: boolean } = {}) {
    const google = fakeAccount(campaigns, adGroups, options)
    mock.method(globalThis, 'fetch', google.handler)
    return google
  }

  /** Previews, then applies with what the preview showed and the given word, as the screen does. */
  async function confirmAndApply(key: string, edit: AdsEdit, word: string | null = null) {
    const preview = await previewAdsEdit(key, edit)
    assert.ok(preview.ok, preview.ok ? '' : preview.error)
    return { preview: preview.data, result: await applyAdsEdit(key, edit, { before: preview.data.before, word }) }
  }

  const alexCampaigns = () => [campaign('201', 'ENABLED', '21', 25, {}, ALEX), campaign('202', 'PAUSED', '22', 25, {}, ALEX)]

  test('the account record holds the word and the ceiling for a client, and neither for Alex', () => {
    assert.deepEqual([findAdsAccount('playday')?.confirmWord, findAdsAccount('playday')?.dailySpendCeiling], ['Playday', 42.41])
    assert.deepEqual([findAdsAccount('alexgrant')?.confirmWord, findAdsAccount('alexgrant')?.dailySpendCeiling], [null, null])
  })

  test('pausing a campaign: preview, validate, one mutate of status only, read back', async () => {
    const google = use(alexCampaigns())
    const { preview, result } = await confirmAndApply('alexgrant', { kind: 'setCampaignStatus', campaignId: '201', status: 'PAUSED' })
    assert.deepEqual(preview, {
      summary: 'Pause the campaign Campaign 201.',
      before: 'On, $25.00 a day',
      after: 'Paused, $25.00 a day',
      warnings: [],
      spendChange: 'This account could then spend up to $0.00 a day, $25.00 less than now.',
      confirmWord: null,
    })
    assert.ok(result.ok && result.data.verified)
    assert.deepEqual(google.mutates.map(m => m.body.validateOnly), [true, true, false])
    assert.ok(google.mutates.every(m => m.url.endsWith(`/customers/${ALEX}/campaigns:mutate`) && m.body.partialFailure === false))
    assert.deepEqual(google.real()[0].body.operations, [{ update: { resourceName: `customers/${ALEX}/campaigns/201`, status: 'PAUSED' }, updateMask: 'status' }])
    assert.match(google.queries.at(-1) ?? '', /FROM campaign WHERE campaign\.id = 201$/)
  })

  test('switching a campaign on in Alex\'s account needs no word and has no ceiling', async () => {
    const google = use(alexCampaigns())
    const { preview, result } = await confirmAndApply('alexgrant', { kind: 'setCampaignStatus', campaignId: '202', status: 'ENABLED' })
    assert.equal(preview.confirmWord, null)
    assert.equal(preview.spendChange, 'This account could then spend up to $50.00 a day, $25.00 more than now.')
    assert.deepEqual([preview.before, preview.after], ['Paused, $25.00 a day', 'On, $25.00 a day'])
    assert.ok(result.ok && result.data.verified)
    assert.deepEqual(google.real()[0].body.operations, [{ update: { resourceName: `customers/${ALEX}/campaigns/202`, status: 'ENABLED' }, updateMask: 'status' }])
  })

  test('an ad group is paused and switched on by status alone', async () => {
    const groups = [adGroup('301', 'ENABLED'), adGroup('302', 'PAUSED', 'PAUSED')]
    const google = use(alexCampaigns(), groups)
    const paused = await confirmAndApply('alexgrant', { kind: 'setAdGroupStatus', adGroupId: '301', status: 'PAUSED' })
    assert.deepEqual(paused.preview, {
      summary: 'Pause the ad group Group 301 in Campaign 101.',
      before: 'On',
      after: 'Paused',
      warnings: [],
      spendChange: 'No budget changes. Its campaign has one ad group fewer to spend its daily budget on.',
      confirmWord: null,
    })
    assert.ok(paused.result.ok && paused.result.data.verified)
    const on = await confirmAndApply('alexgrant', { kind: 'setAdGroupStatus', adGroupId: '302', status: 'ENABLED' })
    assert.deepEqual(on.preview.warnings, ['Its campaign is paused, so this ad group will not show until the campaign is switched on'])
    assert.equal(on.preview.spendChange, 'No budget changes. Its campaign can spend more of its daily budget once this ad group is on.')
    assert.ok(on.result.ok && on.result.data.verified)
    assert.deepEqual(
      google.real().map(m => [m.url.split('/').at(-1), m.body.operations]),
      [
        ['adGroups:mutate', [{ update: { resourceName: `customers/${ALEX}/adGroups/301`, status: 'PAUSED' }, updateMask: 'status' }]],
        ['adGroups:mutate', [{ update: { resourceName: `customers/${ALEX}/adGroups/302`, status: 'ENABLED' }, updateMask: 'status' }]],
      ],
    )
  })

  test('a budget change sends the amount in micros and nothing else', async () => {
    const google = use(alexCampaigns())
    const { preview, result } = await confirmAndApply('alexgrant', { kind: 'setCampaignBudget', campaignId: '201', dailyBudget: 27.5 })
    assert.deepEqual(preview, {
      summary: 'Raise the daily budget of the campaign Campaign 201.',
      before: '$25.00 a day',
      after: '$27.50 a day',
      warnings: ['Google can spend up to twice the daily budget on a busy day, and evens it out over the month'],
      spendChange: 'This account could then spend up to $27.50 a day, $2.50 more than now.',
      confirmWord: null,
    })
    assert.ok(result.ok && result.data.verified)
    assert.ok(google.mutates.every(m => m.url.endsWith(`/customers/${ALEX}/campaignBudgets:mutate`)))
    assert.deepEqual(google.real()[0].body.operations, [{ update: { resourceName: `customers/${ALEX}/campaignBudgets/21`, amountMicros: '27500000' }, updateMask: 'amount_micros' }])
    assert.match(google.queries.at(-1) ?? '', /FROM campaign_budget WHERE campaign_budget\.id = 21$/)
  })

  test('the budget of a paused campaign says nothing is spent until it is switched on', async () => {
    use(alexCampaigns())
    const preview = await previewAdsEdit('alexgrant', { kind: 'setCampaignBudget', campaignId: '202', dailyBudget: 10 })
    assert.equal(preview.ok && preview.data.spendChange, 'This campaign is paused, so nothing changes until it is switched on. It could then spend up to $10.00 a day.')
    assert.deepEqual(preview.ok && [preview.data.summary, preview.data.warnings], ['Lower the daily budget of the campaign Campaign 202.', []])
  })

  test('a change Google accepted but the read does not show is reported as made, unverified', async () => {
    use(alexCampaigns(), [], { forgetful: true })
    const { result } = await confirmAndApply('alexgrant', { kind: 'setCampaignBudget', campaignId: '201', dailyBudget: 30 })
    assert.ok(result.ok && result.data.verified === false && result.data.warnings.some(w => w.startsWith('Google accepted the change')))
  })

  test('floor and ceiling per change: not below 1, not above ten times the budget as it stands', async () => {
    const google = use(alexCampaigns())
    const budget = (dailyBudget: number): AdsEdit => ({ kind: 'setCampaignBudget', campaignId: '201', dailyBudget })
    const refusals: [number, string][] = [
      [0.99, 'A daily budget cannot go below $1.00 here. Pause the campaign instead'],
      [0.01, 'A daily budget cannot go below $1.00 here. Pause the campaign instead'],
      [250.01, 'That is more than ten times the budget as it stands ($25.00 a day). Raise it in smaller steps'],
      [5000, 'That is more than ten times the budget as it stands ($25.00 a day). Raise it in smaller steps'],
      [25, 'That is the budget as it already stands, so nothing would change'],
    ]
    for (const [amount, error] of refusals) {
      assert.deepEqual(await previewAdsEdit('alexgrant', budget(amount)), { ok: false, error }, String(amount))
      assert.deepEqual(await applyAdsEdit('alexgrant', budget(amount), { before: '$25.00 a day', word: null }), { ok: false, error }, String(amount))
    }
    assert.equal(google.mutates.length, 0)
    for (const amount of [1, 250]) assert.equal((await previewAdsEdit('alexgrant', budget(amount))).ok, true, String(amount))
  })

  test('a shared budget and a budget that is not daily cannot be changed', async () => {
    const google = use(playdayCampaigns())
    const error = 'That budget is shared with another campaign or is not a daily budget, so it cannot be changed here'
    for (const campaignId of ['104', '105', '108']) {
      const edit: AdsEdit = { kind: 'setCampaignBudget', campaignId, dailyBudget: 2 }
      assert.deepEqual(await previewAdsEdit('playday', edit), { ok: false, error }, campaignId)
      assert.deepEqual(await applyAdsEdit('playday', edit, { before: '$20.00 a day', word: 'Playday' }), { ok: false, error }, campaignId)
    }
    assert.equal(google.mutates.length, 0)
  })

  test('a removed, ended or missing target is refused before Google is asked to change anything', async () => {
    const google = use(playdayCampaigns(), [adGroup('301', 'REMOVED'), adGroup('302', 'PAUSED', 'REMOVED')])
    const anyWord: AdsEditConfirmation = { before: 'Paused', word: 'Playday' }
    const cases: [AdsEdit, string][] = [
      [{ kind: 'setCampaignStatus', campaignId: '106', status: 'ENABLED' }, 'That campaign has been removed, so it cannot be changed here'],
      [{ kind: 'setCampaignStatus', campaignId: '106', status: 'PAUSED' }, 'That campaign has been removed, so it cannot be changed here'],
      [{ kind: 'setCampaignBudget', campaignId: '106', dailyBudget: 5 }, 'That campaign has been removed, so it cannot be changed here'],
      [{ kind: 'setCampaignStatus', campaignId: '107', status: 'ENABLED' }, 'That campaign has ended, so it cannot be switched on here. Give it a new end date in Google Ads first'],
      [{ kind: 'setCampaignStatus', campaignId: '999', status: 'PAUSED' }, 'That campaign is not in this account'],
      [{ kind: 'setCampaignBudget', campaignId: '999', dailyBudget: 5 }, 'That campaign is not in this account'],
      [{ kind: 'setCampaignStatus', campaignId: '101', status: 'ENABLED' }, 'That campaign is already switched on'],
      [{ kind: 'setCampaignStatus', campaignId: '103', status: 'PAUSED' }, 'That campaign is already paused'],
      [{ kind: 'setCampaignStatus', campaignId: '108', status: 'ENABLED' }, "That campaign's budget is not a daily one, so it cannot be checked against what Playday may spend. It is not switched on from here"],
      [{ kind: 'setAdGroupStatus', adGroupId: '301', status: 'ENABLED' }, 'That ad group has been removed, so it cannot be changed here'],
      [{ kind: 'setAdGroupStatus', adGroupId: '302', status: 'ENABLED' }, 'That ad group has been removed, so it cannot be changed here'],
      [{ kind: 'setAdGroupStatus', adGroupId: '999', status: 'PAUSED' }, 'That ad group is not in this account'],
    ]
    for (const [edit, error] of cases) {
      assert.deepEqual(await previewAdsEdit('playday', edit), { ok: false, error }, `${edit.kind} preview`)
      assert.deepEqual(await applyAdsEdit('playday', edit, anyWord), { ok: false, error }, `${edit.kind} apply`)
    }
    assert.equal(google.mutates.length, 0)
  })

  test('a campaign Google marks as ended cannot be switched on, even with no end date in the row', async () => {
    use([campaign('201', 'PAUSED', '21', 25, { campaign: { primaryStatus: 'ENDED' } }, ALEX)])
    assert.deepEqual(await previewAdsEdit('alexgrant', { kind: 'setCampaignStatus', campaignId: '201', status: 'ENABLED' }), { ok: false, error: 'That campaign has ended, so it cannot be switched on here. Give it a new end date in Google Ads first' })
  })

  test('Playday: the ceiling counts every switched-on campaign, and stops a switch-on that would pass it', async () => {
    const google = use(playdayCampaigns())
    const refused = { ok: false, error: 'Not changed. Playday could then spend up to $47.41 a day, and this dashboard may not take it above $42.41 a day' }
    const edit: AdsEdit = { kind: 'setCampaignStatus', campaignId: '103', status: 'ENABLED' }
    assert.deepEqual(await previewAdsEdit('playday', edit), refused)
    assert.deepEqual(await applyAdsEdit('playday', edit, { before: 'Paused, $5.00 a day', word: 'Playday' }), refused)
    assert.equal(google.mutates.length, 0)
  })

  test('Playday: the ceiling stops a budget raise that would pass it, to the cent', async () => {
    const campaigns = playdayCampaigns()
    campaigns[0].campaignBudget!.amountMicros = '20000000'
    const google = use(campaigns)
    const raise = (dailyBudget: number): AdsEdit => ({ kind: 'setCampaignBudget', campaignId: '102', dailyBudget })
    assert.deepEqual(await previewAdsEdit('playday', raise(22.42)), { ok: false, error: 'Not changed. Playday could then spend up to $42.42 a day, and this dashboard may not take it above $42.41 a day' })
    assert.deepEqual(await applyAdsEdit('playday', raise(22.42), { before: '$12.41 a day', word: 'Playday' }), { ok: false, error: 'Not changed. Playday could then spend up to $42.42 a day, and this dashboard may not take it above $42.41 a day' })
    assert.equal(google.mutates.length, 0)
    const atCeiling = await previewAdsEdit('playday', raise(22.41))
    assert.ok(atCeiling.ok)
    assert.equal(atCeiling.data.spendChange, 'This account could then spend up to $42.41 a day, $10.00 more than now.')
    assert.equal(atCeiling.data.confirmWord, 'Playday')
  })

  test('Playday: room under the ceiling lets a campaign on, with the word', async () => {
    const campaigns = playdayCampaigns()
    campaigns[1].campaign!.status = 'PAUSED'
    const google = use(campaigns)
    const { preview, result } = await confirmAndApply('playday', { kind: 'setCampaignStatus', campaignId: '103', status: 'ENABLED' }, 'Playday')
    assert.equal(preview.confirmWord, 'Playday')
    assert.equal(preview.spendChange, 'This account could then spend up to $35.00 a day, $5.00 more than now.')
    assert.ok(result.ok && result.data.verified)
    assert.ok(google.real()[0].url.endsWith(`/customers/${PLAYDAY}/campaigns:mutate`))
  })

  test('Playday: a missing or wrong word stops the change before Google is asked to validate it', async () => {
    const campaigns = playdayCampaigns()
    campaigns[1].campaign!.status = 'PAUSED'
    const google = use(campaigns, [adGroup('301', 'PAUSED')])
    const spendMore: [AdsEdit, string][] = [
      [{ kind: 'setCampaignStatus', campaignId: '103', status: 'ENABLED' }, 'Paused, $5.00 a day'],
      [{ kind: 'setAdGroupStatus', adGroupId: '301', status: 'ENABLED' }, 'Paused'],
      [{ kind: 'setCampaignBudget', campaignId: '101', dailyBudget: 31 }, '$30.00 a day'],
      [{ kind: 'setCampaignBudget', campaignId: '103', dailyBudget: 6 }, '$5.00 a day'],
    ]
    for (const [edit, before] of spendMore) {
      const preview = await previewAdsEdit('playday', edit)
      assert.equal(preview.ok && preview.data.confirmWord, 'Playday', edit.kind)
      assert.equal(preview.ok && preview.data.before, before, edit.kind)
      for (const word of [null, '', '   ']) assert.deepEqual(await applyAdsEdit('playday', edit, { before, word }), { ok: false, error: 'Type Playday to confirm this change' }, `${edit.kind} ${String(word)}`)
      for (const word of ['yes', 'Play day', 'Playdays', 'alexgrant']) assert.deepEqual(await applyAdsEdit('playday', edit, { before, word }), { ok: false, error: 'That is not the word. Type Playday to confirm this change' }, `${edit.kind} ${word}`)
    }
    assert.equal(google.real().length, 0)
    assert.equal(google.mutates.length, spendMore.length, 'only the previews reached Google')
  })

  test('Playday: the word is compared trimmed and in any case', async () => {
    for (const word of ['Playday', 'playday', '  PLAYDAY ']) {
      const google = use(playdayCampaigns(), [adGroup('301', 'PAUSED')])
      const result = await applyAdsEdit('playday', { kind: 'setAdGroupStatus', adGroupId: '301', status: 'ENABLED' }, { before: 'Paused', word })
      assert.ok(result.ok && result.data.verified, word)
      assert.equal(google.real().length, 1)
    }
  })

  test('Playday: pausing and lowering need no word and are not held by the ceiling, even when the account is already over it', async () => {
    const campaigns = playdayCampaigns()
    campaigns[2].campaign!.status = 'ENABLED'
    const google = use(campaigns, [adGroup('301', 'ENABLED')])
    assert.equal(dailySpendMicros(campaigns), 47_410_000)
    const edits: AdsEdit[] = [
      { kind: 'setCampaignBudget', campaignId: '101', dailyBudget: 29 },
      { kind: 'setCampaignStatus', campaignId: '103', status: 'PAUSED' },
      { kind: 'setAdGroupStatus', adGroupId: '301', status: 'PAUSED' },
    ]
    for (const edit of edits) {
      const { preview, result } = await confirmAndApply('playday', edit)
      assert.equal(preview.confirmWord, null, edit.kind)
      assert.ok(result.ok && result.data.verified, edit.kind)
    }
    assert.equal(google.real().length, 3)
    assert.equal(dailySpendMicros(campaigns), 41_410_000)
  })

  test('a confirmation for the account as it was is refused, and nothing is sent', async () => {
    const campaigns = alexCampaigns()
    const google = use(campaigns, [adGroup('301', 'ENABLED')])
    const budget: AdsEdit = { kind: 'setCampaignBudget', campaignId: '201', dailyBudget: 40 }
    const status: AdsEdit = { kind: 'setCampaignStatus', campaignId: '202', status: 'ENABLED' }
    const [budgetPreview, statusPreview] = [await previewAdsEdit('alexgrant', budget), await previewAdsEdit('alexgrant', status)]
    assert.ok(budgetPreview.ok && statusPreview.ok)
    const previews = google.mutates.length

    // Someone changes both budgets in Google Ads between the preview and the confirmation.
    campaigns[0].campaignBudget!.amountMicros = '30000000'
    campaigns[1].campaignBudget!.amountMicros = '90000000'
    assert.deepEqual(await applyAdsEdit('alexgrant', budget, { before: budgetPreview.data.before, word: null }), STALE)
    assert.deepEqual(await applyAdsEdit('alexgrant', status, { before: statusPreview.data.before, word: null }), STALE)
    assert.deepEqual(await applyAdsEdit('alexgrant', { kind: 'setAdGroupStatus', adGroupId: '301', status: 'PAUSED' }, { before: 'Paused', word: null }), STALE)
    assert.deepEqual(await applyAdsEdit('alexgrant', budget, { before: null, word: null }), STALE)
    assert.equal(google.mutates.length, previews, 'no validate and no mutate after the previews')

    const fresh = await confirmAndApply('alexgrant', budget)
    assert.equal(fresh.preview.before, '$30.00 a day')
    assert.ok(fresh.result.ok)
  })

  test('no preview of these three ever sends a real mutate', async () => {
    const google = use(playdayCampaigns().map(row => (row.campaign?.id === '102' ? { ...row, campaign: { ...row.campaign, status: 'PAUSED' } } : row)), [adGroup('301', 'ENABLED'), adGroup('302', 'PAUSED')])
    const edits: AdsEdit[] = [
      { kind: 'setCampaignStatus', campaignId: '101', status: 'PAUSED' },
      { kind: 'setCampaignStatus', campaignId: '103', status: 'ENABLED' },
      { kind: 'setAdGroupStatus', adGroupId: '301', status: 'PAUSED' },
      { kind: 'setAdGroupStatus', adGroupId: '302', status: 'ENABLED' },
      { kind: 'setCampaignBudget', campaignId: '101', dailyBudget: 35 },
      { kind: 'setCampaignBudget', campaignId: '101', dailyBudget: 3 },
    ]
    for (const edit of edits) {
      const preview = await previewAdsEdit('playday', edit)
      assert.ok(preview.ok, `${edit.kind} ${preview.ok ? '' : preview.error}`)
      assert.equal(typeof preview.data.spendChange, 'string', edit.kind)
    }
    assert.equal(google.mutates.length, edits.length)
    assert.ok(google.mutates.every(m => m.body.validateOnly === true && m.body.partialFailure === false))
  })

  test('a stale confirmation is refused for the older kinds of edit too', async () => {
    const google = use(alexCampaigns())
    mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const query = String(JSON.parse(String(init?.body ?? '{}')).query ?? '')
      const json = (rows: GoogleAdsRow[]) => new Response(JSON.stringify([{ results: rows }]), { status: 200 })
      if (query.includes('FROM ad_group WHERE')) return json([{ adGroup: { id: '301', name: 'Group 301', status: 'ENABLED', type: 'SEARCH_STANDARD' }, campaign: { name: 'Campaign 201', status: 'ENABLED' } }])
      if (query.includes('FROM ad_group_criterion')) return json([{ adGroupCriterion: { criterionId: '9', keyword: { text: 'class booking', matchType: 'EXACT' }, negative: false, status: 'PAUSED' } }])
      return google.handler(input, init)
    })
    // The preview said "Enabled"; the keyword has been paused and re-enabling was asked for since.
    assert.deepEqual(await applyAdsEdit('alexgrant', { kind: 'setKeywordStatus', adGroupId: '301', keywordId: '9', status: 'ENABLED' }, { before: 'Enabled', word: null }), STALE)
    assert.equal(google.mutates.length, 0)
  })
})
