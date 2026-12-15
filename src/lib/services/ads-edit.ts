import { localParts } from '@/lib/time'
import { adGroupTakesKeywords, adsErrorMessage, adsTarget, adUrlEditable, budgetEditable, clearAdsCache, findAdsAccount, type AdsAccount } from '@/lib/services/ads-report'
import {
  GoogleAdsError,
  mutateGoogleAds,
  searchGoogleAds,
  type GoogleAdsMutateService,
  type GoogleAdsOperation,
  type GoogleAdsRow,
  type GoogleAdsTarget,
} from '@/lib/services/google-ads'
import { adsEditSchema } from '@/lib/validators/ads'
import type { AdsEdit, AdsEditConfirmation, AdsEditPreview, AdsEditReceipt, AdsMatchType, AdsResult } from '@/types/ads'

/**
 * The only code in this app that changes a Google Ads account. Server only; the caller checks the
 * session (src/app/dashboard/ads/actions.ts).
 *
 * What it can do is the AdsEdit union and nothing more: add, replace, pause, enable or remove a
 * keyword, add a negative keyword, change where one ad sends people, switch a campaign or an ad
 * group on or pause it, and change a campaign's own daily budget. There is one planner per kind and
 * no path that takes an operation from a caller. The customer id comes from the account
 * list, every resource name is built here from digit ids, and each id is first found in the
 * account by a read, so an id from another account plans nothing. A request carries one operation,
 * except a replace, which is a remove and an add that land together or not at all.
 *
 * The three changes that touch spending carry more: the preview says what the account could then
 * spend, a client's account asks for its word before anything that lets it spend more and is held
 * under its ceiling, and pausing or lowering is never held back by either.
 */

/** A reason this edit will not be sent, already in words Alex can read. */
class EditRefused extends Error {
  constructor(readonly sentence: string) {
    super(sentence)
    this.name = 'EditRefused'
  }
}

type Keyword = { text: string; matchType: AdsMatchType }

interface EditPlan {
  service: GoogleAdsMutateService
  operations: GoogleAdsOperation[]
  /** spendChange and confirmWord are left out by the kinds that do not touch spending, and read as null. */
  preview: Pick<AdsEditPreview, 'summary' | 'before' | 'after' | 'warnings'> & Partial<AdsEditPreview>
  /** Reads the change back from Google. `created` is the resource names Google returned. True when it is as intended. */
  confirm: (created: string[]) => Promise<boolean>
}

const DIGITS = /^\d{1,20}$/
const CREATED_NAME = /^customers\/\d{10}\/(adGroupCriteria|campaignCriteria)\/\d{1,20}~\d{1,20}$/

function digits(value: string): string {
  if (!DIGITS.test(value)) throw new EditRefused('That change could not be read')
  return value
}

export function keywordWords({ text, matchType }: Keyword): string {
  return `${matchType.toLowerCase()} "${text}"`
}

function sameText(a: string | undefined, b: string): boolean {
  return (a ?? '').trim().toLowerCase() === b.trim().toLowerCase()
}

function matchTypeOf(value: string | undefined): AdsMatchType {
  return value === 'EXACT' || value === 'PHRASE' ? value : 'BROAD'
}

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)

/**
 * Whether a negative keyword would stop a keyword's own text from showing. Negatives match
 * literally (no close variants): exact is the same words in order, phrase is the words in order
 * somewhere inside, broad is every word present in any order.
 */
export function negativeBlocks(negative: Keyword, keywordText: string): boolean {
  const neg = words(negative.text)
  const kw = words(keywordText)
  if (neg.length === 0 || neg.length > kw.length) return false
  if (negative.matchType === 'EXACT') return neg.length === kw.length && neg.every((word, i) => word === kw[i])
  if (negative.matchType === 'BROAD') return neg.every(word => kw.includes(word))
  return kw.some((_, start) => neg.every((word, i) => kw[start + i] === word))
}

function listSome(items: string[]): string {
  const shown = items.slice(0, 3).map(item => `"${item}"`)
  return items.length > 3 ? `${shown.join(', ')} and ${items.length - 3} more` : shown.join(', ')
}

/** Whether a final URL is on a host the account may send people to. */
export function hostAllowed(finalUrl: string, allowedHosts: ReadonlySet<string>): boolean {
  return URL.canParse(finalUrl) && allowedHosts.has(new URL(finalUrl).hostname.toLowerCase())
}

/** The hosts the account's own ads already use, for accounts whose site is not this app. */
export function hostsInUse(adRows: GoogleAdsRow[]): Set<string> {
  const hosts = new Set<string>()
  for (const row of adRows) {
    for (const url of row.adGroupAd?.ad?.finalUrls ?? []) {
      if (URL.canParse(url) && new URL(url).protocol === 'https:') hosts.add(new URL(url).hostname.toLowerCase())
    }
  }
  return hosts
}

interface AdGroupState {
  name: string
  /** The same rule the report uses for its takesKeywords flag. */
  takesKeywords: boolean
  campaignName: string
  /** True when the ad group and its campaign are both enabled. */
  live: boolean
  /** Keyword criteria that are not removed, negatives included. */
  criteria: GoogleAdsRow[]
}

async function readAdGroup(target: GoogleAdsTarget, adGroupId: string): Promise<AdGroupState> {
  const [groups, criteria] = await Promise.all([
    searchGoogleAds({ ...target, query: `SELECT ad_group.id, ad_group.name, ad_group.status, ad_group.type, campaign.name, campaign.status FROM ad_group WHERE ad_group.id = ${adGroupId}` }),
    searchGoogleAds({
      ...target,
      query:
        `SELECT ad_group_criterion.criterion_id, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.negative, ad_group_criterion.status ` +
        `FROM ad_group_criterion WHERE ad_group.id = ${adGroupId} AND ad_group_criterion.type = 'KEYWORD' AND ad_group_criterion.status != 'REMOVED'`,
    }),
  ])
  const group = groups[0]
  if (!group || group.adGroup?.status === 'REMOVED' || group.campaign?.status === 'REMOVED') throw new EditRefused('That ad group is not in this account')
  return {
    name: group.adGroup?.name ?? 'this ad group',
    takesKeywords: adGroupTakesKeywords(group.adGroup?.type),
    campaignName: group.campaign?.name ?? '',
    live: group.adGroup?.status === 'ENABLED' && group.campaign?.status === 'ENABLED',
    criteria,
  }
}

function refuseIfNoKeywords(state: AdGroupState): void {
  if (!state.takesKeywords) throw new EditRefused('This kind of ad group cannot hold keywords')
}

function findKeyword(state: AdGroupState, keywordId: string): { keyword: Keyword; status: 'ENABLED' | 'PAUSED' } {
  const row = state.criteria.find(c => String(c.adGroupCriterion?.criterionId ?? '') === keywordId && c.adGroupCriterion?.negative !== true)
  const text = row?.adGroupCriterion?.keyword?.text
  if (!row || !text) throw new EditRefused('That keyword is not in this ad group any more')
  return { keyword: { text, matchType: matchTypeOf(row.adGroupCriterion?.keyword?.matchType) }, status: row.adGroupCriterion?.status === 'ENABLED' ? 'ENABLED' : 'PAUSED' }
}

function refuseDuplicate(state: AdGroupState, keyword: Keyword, exceptId: string | null): void {
  const twin = state.criteria.find(
    c =>
      c.adGroupCriterion?.negative !== true &&
      String(c.adGroupCriterion?.criterionId ?? '') !== exceptId &&
      sameText(c.adGroupCriterion?.keyword?.text, keyword.text) &&
      matchTypeOf(c.adGroupCriterion?.keyword?.matchType) === keyword.matchType,
  )
  if (twin) throw new EditRefused(twin.adGroupCriterion?.status === 'PAUSED' ? 'That keyword is already in this ad group, paused. Enable it instead' : 'That keyword is already in this ad group')
}

function newKeywordWarnings(state: AdGroupState, keyword: Keyword): string[] {
  const warnings: string[] = []
  if (!state.live) warnings.push('This ad group or its campaign is paused, so the keyword will not show until both are enabled')
  const blockers = state.criteria.flatMap(c => {
    const text = c.adGroupCriterion?.keyword?.text
    const blocks = c.adGroupCriterion?.negative === true && text && negativeBlocks({ text, matchType: matchTypeOf(c.adGroupCriterion?.keyword?.matchType) }, keyword.text)
    return blocks ? [text] : []
  })
  if (blockers.length > 0) warnings.push(`A negative keyword in this ad group would block it: ${listSome(blockers)}`)
  if (keyword.matchType === 'BROAD') warnings.push('Broad match shows for loosely related searches and can spend quickly')
  return warnings
}

function criterionName(target: GoogleAdsTarget, adGroupId: string, keywordId: string): string {
  return `customers/${target.customerId}/adGroupCriteria/${adGroupId}~${keywordId}`
}

async function readCriterion(target: GoogleAdsTarget, resourceName: string): Promise<GoogleAdsRow | undefined> {
  if (!CREATED_NAME.test(resourceName) || !resourceName.startsWith(`customers/${target.customerId}/adGroupCriteria/`)) return undefined
  const rows = await searchGoogleAds({
    ...target,
    query:
      `SELECT ad_group_criterion.criterion_id, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.negative, ad_group_criterion.status ` +
      `FROM ad_group_criterion WHERE ad_group_criterion.resource_name = '${resourceName}'`,
  })
  return rows[0]
}

function isKeyword(row: GoogleAdsRow | undefined, keyword: Keyword, negative: boolean): boolean {
  const c = row?.adGroupCriterion
  return c !== undefined && c.status !== 'REMOVED' && (c.negative === true) === negative && sameText(c.keyword?.text, keyword.text) && matchTypeOf(c.keyword?.matchType) === keyword.matchType
}

async function isGone(target: GoogleAdsTarget, resourceName: string): Promise<boolean> {
  const row = await readCriterion(target, resourceName)
  return row === undefined || row.adGroupCriterion?.status === 'REMOVED'
}

async function planAddKeyword(target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'addKeyword' }>): Promise<EditPlan> {
  const adGroupId = digits(edit.adGroupId)
  const state = await readAdGroup(target, adGroupId)
  refuseIfNoKeywords(state)
  const keyword: Keyword = { text: edit.text, matchType: edit.matchType }
  refuseDuplicate(state, keyword, null)
  return {
    service: 'adGroupCriteria',
    operations: [{ create: { adGroup: `customers/${target.customerId}/adGroups/${adGroupId}`, status: 'ENABLED', keyword } }],
    preview: { summary: `Add ${keywordWords(keyword)} keyword to ${state.name}.`, before: null, after: keywordWords(keyword), warnings: newKeywordWarnings(state, keyword) },
    confirm: async created => isKeyword(await readCriterion(target, created[0] ?? ''), keyword, false),
  }
}

async function planReplaceKeyword(target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'replaceKeyword' }>): Promise<EditPlan> {
  const adGroupId = digits(edit.adGroupId)
  const keywordId = digits(edit.keywordId)
  const state = await readAdGroup(target, adGroupId)
  refuseIfNoKeywords(state)
  const old = findKeyword(state, keywordId)
  const keyword: Keyword = { text: edit.text, matchType: edit.matchType }
  if (sameText(old.keyword.text, keyword.text) && old.keyword.matchType === keyword.matchType) throw new EditRefused('That is the keyword as it already stands, so nothing would change')
  refuseDuplicate(state, keyword, keywordId)
  const oldName = criterionName(target, adGroupId, keywordId)
  return {
    service: 'adGroupCriteria',
    operations: [{ remove: oldName }, { create: { adGroup: `customers/${target.customerId}/adGroups/${adGroupId}`, status: old.status, keyword } }],
    preview: {
      summary: `Replace ${keywordWords(old.keyword)} with ${keywordWords(keyword)} in ${state.name}.`,
      before: keywordWords(old.keyword),
      after: keywordWords(keyword),
      warnings: [
        'Google cannot edit a keyword, so the old one is removed and a new one added. The new one starts with no history or quality score',
        ...(old.status === 'PAUSED' ? ['The old keyword is paused, so the new one starts paused too'] : []),
        ...newKeywordWarnings(state, keyword).filter(warning => old.status === 'ENABLED' || !warning.startsWith('This ad group')),
      ],
    },
    confirm: async created => {
      const createdName = created.find(name => name !== oldName) ?? ''
      const [gone, added] = await Promise.all([isGone(target, oldName), readCriterion(target, createdName)])
      return gone && isKeyword(added, keyword, false)
    },
  }
}

async function planSetKeywordStatus(target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'setKeywordStatus' }>): Promise<EditPlan> {
  const adGroupId = digits(edit.adGroupId)
  const keywordId = digits(edit.keywordId)
  if (edit.status !== 'ENABLED' && edit.status !== 'PAUSED') throw new EditRefused('That change could not be read')
  const state = await readAdGroup(target, adGroupId)
  const current = findKeyword(state, keywordId)
  if (current.status === edit.status) throw new EditRefused(edit.status === 'PAUSED' ? 'That keyword is already paused' : 'That keyword is already enabled')
  const resourceName = criterionName(target, adGroupId, keywordId)
  const pausing = edit.status === 'PAUSED'
  return {
    service: 'adGroupCriteria',
    operations: [{ update: { resourceName, status: edit.status }, updateMask: 'status' }],
    preview: {
      summary: `${pausing ? 'Pause' : 'Enable'} ${keywordWords(current.keyword)} in ${state.name}.`,
      before: pausing ? 'Enabled' : 'Paused',
      after: pausing ? 'Paused' : 'Enabled',
      warnings: !pausing && !state.live ? ['This ad group or its campaign is paused, so the keyword will not show until both are enabled'] : [],
    },
    confirm: async () => (await readCriterion(target, resourceName))?.adGroupCriterion?.status === edit.status,
  }
}

async function planRemoveKeyword(target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'removeKeyword' }>): Promise<EditPlan> {
  const adGroupId = digits(edit.adGroupId)
  const keywordId = digits(edit.keywordId)
  const state = await readAdGroup(target, adGroupId)
  const current = findKeyword(state, keywordId)
  const resourceName = criterionName(target, adGroupId, keywordId)
  return {
    service: 'adGroupCriteria',
    operations: [{ remove: resourceName }],
    preview: {
      summary: `Remove ${keywordWords(current.keyword)} from ${state.name}.`,
      before: keywordWords(current.keyword),
      after: null,
      warnings: ['A removed keyword cannot be brought back, only added again with no history. Pausing it keeps the history'],
    },
    confirm: () => isGone(target, resourceName),
  }
}

function refuseIfBlocking(account: AdsAccount, blocked: string[], scope: 'ad group' | 'campaign'): void {
  if (account.refuseBlockingNegatives && blocked.length > 0) {
    throw new EditRefused(`Not added. It would block ${account.name}'s own keywords in this ${scope}: ${listSome(blocked)}`)
  }
}

async function planAddAdGroupNegative(account: AdsAccount, target: GoogleAdsTarget, adGroupId: string, keyword: Keyword): Promise<EditPlan> {
  const state = await readAdGroup(target, adGroupId)
  refuseIfNoKeywords(state)
  const twin = state.criteria.some(
    c => c.adGroupCriterion?.negative === true && sameText(c.adGroupCriterion.keyword?.text, keyword.text) && matchTypeOf(c.adGroupCriterion.keyword?.matchType) === keyword.matchType,
  )
  if (twin) throw new EditRefused('That negative keyword is already on this ad group')
  const blocked = [
    ...new Set(
      state.criteria.flatMap(c => {
        const text = c.adGroupCriterion?.keyword?.text
        return c.adGroupCriterion?.negative !== true && text && negativeBlocks(keyword, text) ? [text] : []
      }),
    ),
  ]
  refuseIfBlocking(account, blocked, 'ad group')
  return {
    service: 'adGroupCriteria',
    operations: [{ create: { adGroup: `customers/${target.customerId}/adGroups/${adGroupId}`, negative: true, keyword } }],
    preview: {
      summary: `Add ${keywordWords(keyword)} as a negative keyword on ${state.name}.`,
      before: null,
      after: `${keywordWords(keyword)} (negative)`,
      warnings: blocked.length > 0 ? [`This would block keywords of your own in this ad group: ${listSome(blocked)}`] : [],
    },
    confirm: async created => isKeyword(await readCriterion(target, created[0] ?? ''), keyword, true),
  }
}

async function planAddCampaignNegative(account: AdsAccount, target: GoogleAdsTarget, campaignId: string, keyword: Keyword): Promise<EditPlan> {
  const [campaigns, negatives, keywords] = await Promise.all([
    searchGoogleAds({ ...target, query: `SELECT campaign.id, campaign.name, campaign.status FROM campaign WHERE campaign.id = ${campaignId}` }),
    searchGoogleAds({
      ...target,
      query:
        `SELECT campaign_criterion.criterion_id, campaign_criterion.keyword.text, campaign_criterion.keyword.match_type, campaign_criterion.negative ` +
        `FROM campaign_criterion WHERE campaign.id = ${campaignId} AND campaign_criterion.type = 'KEYWORD' AND campaign_criterion.negative = TRUE`,
    }),
    searchGoogleAds({
      ...target,
      query:
        `SELECT ad_group_criterion.keyword.text, ad_group_criterion.negative FROM ad_group_criterion WHERE campaign.id = ${campaignId} ` +
        `AND ad_group_criterion.type = 'KEYWORD' AND ad_group_criterion.negative = FALSE AND ad_group_criterion.status != 'REMOVED' AND ad_group.status != 'REMOVED'`,
    }),
  ])
  const campaign = campaigns[0]?.campaign
  if (!campaign || campaign.status === 'REMOVED') throw new EditRefused('That campaign is not in this account')
  const isTwin = (row: GoogleAdsRow) => sameText(row.campaignCriterion?.keyword?.text, keyword.text) && matchTypeOf(row.campaignCriterion?.keyword?.matchType) === keyword.matchType
  if (negatives.some(isTwin)) throw new EditRefused('That negative keyword is already on this campaign')
  const blocked = [...new Set(keywords.flatMap(row => (row.adGroupCriterion?.keyword?.text && negativeBlocks(keyword, row.adGroupCriterion.keyword.text) ? [row.adGroupCriterion.keyword.text] : [])))]
  refuseIfBlocking(account, blocked, 'campaign')
  return {
    service: 'campaignCriteria',
    operations: [{ create: { campaign: `customers/${target.customerId}/campaigns/${campaignId}`, negative: true, keyword } }],
    preview: {
      summary: `Add ${keywordWords(keyword)} as a negative keyword on the campaign ${campaign.name ?? ''}.`.replace(' .', '.'),
      before: null,
      after: `${keywordWords(keyword)} (negative)`,
      warnings: blocked.length > 0 ? [`This would block keywords of your own in this campaign: ${listSome(blocked)}`] : [],
    },
    confirm: async created => {
      const name = created[0] ?? ''
      if (!CREATED_NAME.test(name) || !name.startsWith(`customers/${target.customerId}/campaignCriteria/`)) return false
      const rows = await searchGoogleAds({
        ...target,
        query: `SELECT campaign_criterion.keyword.text, campaign_criterion.keyword.match_type, campaign_criterion.negative FROM campaign_criterion WHERE campaign_criterion.resource_name = '${name}'`,
      })
      return rows.length === 1 && rows[0].campaignCriterion?.negative === true && isTwin(rows[0])
    },
  }
}

function planAddNegative(account: AdsAccount, target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'addNegative' }>): Promise<EditPlan> {
  const keyword: Keyword = { text: edit.text, matchType: edit.matchType }
  const scopeId = digits(edit.scopeId)
  return edit.scope === 'campaign' ? planAddCampaignNegative(account, target, scopeId, keyword) : planAddAdGroupNegative(account, target, scopeId, keyword)
}

async function planSetAdFinalUrl(account: AdsAccount, target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'setAdFinalUrl' }>): Promise<EditPlan> {
  const adGroupId = digits(edit.adGroupId)
  const adId = digits(edit.adId)
  // Every ad in the account in one read: it finds this ad and, for a client's account, the hosts its ads already use.
  const ads = await searchGoogleAds({
    ...target,
    query:
      `SELECT ad_group_ad.ad.id, ad_group_ad.ad.type, ad_group_ad.ad.final_urls, ad_group_ad.status, ad_group.id, ad_group.name, ad_group.status, campaign.name, campaign.status ` +
      `FROM ad_group_ad WHERE ad_group_ad.status != 'REMOVED' AND ad_group.status != 'REMOVED' AND campaign.status != 'REMOVED'`,
  })
  const row = ads.find(r => String(r.adGroup?.id ?? '') === adGroupId && String(r.adGroupAd?.ad?.id ?? '') === adId)
  if (!row) throw new EditRefused('That ad is not in this account any more')
  const ad = row.adGroupAd?.ad
  if (!ad || !adUrlEditable(ad.type)) throw new EditRefused('Only search ads can have their landing page changed here')

  const allowed = account.appHost ? new Set([account.appHost]) : hostsInUse(ads)
  if (!edit.finalUrl.startsWith('https://') || !hostAllowed(edit.finalUrl, allowed)) {
    throw new EditRefused(account.appHost ? `The landing page has to be an https page on ${account.appHost}` : 'The landing page has to be an https page on a site this account already advertises')
  }
  const current = ad.finalUrls?.[0] ?? null
  if (current === edit.finalUrl) throw new EditRefused('That ad already goes to that page')

  const serving = row.adGroupAd?.status === 'ENABLED' && row.adGroup?.status === 'ENABLED' && row.campaign?.status === 'ENABLED'
  const othersServing = ads.some(r => r !== row && String(r.adGroup?.id ?? '') === adGroupId && r.adGroupAd?.status === 'ENABLED')
  return {
    service: 'ads',
    operations: [{ update: { resourceName: `customers/${target.customerId}/ads/${adId}`, finalUrls: [edit.finalUrl] }, updateMask: 'final_urls' }],
    preview: {
      summary: `Send people who click this ad in ${row.adGroup?.name ?? 'its ad group'} to ${edit.finalUrl}.`,
      before: current,
      after: edit.finalUrl,
      warnings: [
        'Google will review this ad again, and it stops showing until the review is done',
        ...(serving && !othersServing ? ['It is the only enabled ad in its ad group, so the ad group shows nothing during the review'] : []),
      ],
    },
    confirm: async () => {
      const rows = await searchGoogleAds({ ...target, query: `SELECT ad_group_ad.ad.id, ad_group_ad.ad.final_urls FROM ad_group_ad WHERE ad_group.id = ${adGroupId} AND ad_group_ad.ad.id = ${adId}` })
      return rows[0]?.adGroupAd?.ad?.finalUrls?.[0] === edit.finalUrl
    },
  }
}

const CAMPAIGN_STATE =
  'campaign.id, campaign.name, campaign.status, campaign.primary_status, campaign.end_date_time, ' +
  'campaign_budget.resource_name, campaign_budget.amount_micros, campaign_budget.period, campaign_budget.explicitly_shared, campaign_budget.reference_count'

/** Every campaign in the account as it stands now: the one being changed, and the rest for what the account may spend. */
function readCampaigns(target: GoogleAdsTarget): Promise<GoogleAdsRow[]> {
  return searchGoogleAds({ ...target, query: `SELECT ${CAMPAIGN_STATE} FROM campaign` })
}

function findCampaign(rows: GoogleAdsRow[], campaignId: string): GoogleAdsRow {
  const row = rows.find(r => String(r.campaign?.id ?? '') === campaignId)
  if (!row) throw new EditRefused('That campaign is not in this account')
  if (row.campaign?.status === 'REMOVED') throw new EditRefused('That campaign has been removed, so it cannot be changed here')
  return row
}

/**
 * What the account may spend in a day, in micros: the daily budgets of its switched-on campaigns,
 * a budget several campaigns share counted once. `change` is one campaign as it would be afterwards.
 */
export function dailySpendMicros(rows: GoogleAdsRow[], change?: { campaignId: string; status?: 'ENABLED' | 'PAUSED'; amountMicros?: number }): number {
  const budgets = new Map<string, number>()
  for (const row of rows) {
    const changed = change !== undefined && String(row.campaign?.id ?? '') === change.campaignId
    const status = changed && change.status ? change.status : row.campaign?.status
    if (status !== 'ENABLED' || row.campaignBudget?.period !== 'DAILY') continue
    const micros = changed && change.amountMicros !== undefined ? change.amountMicros : Number(row.campaignBudget.amountMicros ?? 0) || 0
    budgets.set(row.campaignBudget.resourceName ?? `campaign-${String(row.campaign?.id ?? '')}`, micros)
  }
  return [...budgets.values()].reduce((sum, micros) => sum + micros, 0)
}

function moneyWords(account: AdsAccount, micros: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: account.currency }).format(micros / 1_000_000)
}

function spendSentence(account: AdsAccount, beforeMicros: number, afterMicros: number): string {
  const after = moneyWords(account, afterMicros)
  if (afterMicros === beforeMicros) return `This account could still spend up to ${after} a day, the same as now.`
  return `This account could then spend up to ${after} a day, ${moneyWords(account, Math.abs(afterMicros - beforeMicros))} ${afterMicros > beforeMicros ? 'more' : 'less'} than now.`
}

/** Holds an account under its ceiling. Only ever called for a change that raises what it may spend. */
function refuseOverCeiling(account: AdsAccount, afterMicros: number): void {
  if (account.dailySpendCeiling === null) return
  const ceilingMicros = Math.round(account.dailySpendCeiling * 1_000_000)
  if (afterMicros > ceilingMicros) {
    throw new EditRefused(`Not changed. ${account.name} could then spend up to ${moneyWords(account, afterMicros)} a day, and this dashboard may not take it above ${moneyWords(account, ceilingMicros)} a day`)
  }
}

async function planSetCampaignStatus(account: AdsAccount, target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'setCampaignStatus' }>): Promise<EditPlan> {
  const campaignId = digits(edit.campaignId)
  if (edit.status !== 'ENABLED' && edit.status !== 'PAUSED') throw new EditRefused('That change could not be read')
  const rows = await readCampaigns(target)
  const row = findCampaign(rows, campaignId)
  const campaign = row.campaign ?? {}
  const on = edit.status === 'ENABLED'
  if (campaign.status === edit.status) throw new EditRefused(on ? 'That campaign is already switched on' : 'That campaign is already paused')
  const endDate = campaign.endDateTime?.slice(0, 10)
  if (on && (campaign.primaryStatus === 'ENDED' || (endDate !== undefined && endDate < localParts(account.timeZone).date))) {
    throw new EditRefused('That campaign has ended, so it cannot be switched on here. Give it a new end date in Google Ads first')
  }
  const daily = row.campaignBudget?.period === 'DAILY'
  if (on && !daily && account.dailySpendCeiling !== null) {
    throw new EditRefused(`That campaign's budget is not a daily one, so it cannot be checked against what ${account.name} may spend. It is not switched on from here`)
  }
  const before = dailySpendMicros(rows)
  const after = dailySpendMicros(rows, { campaignId, status: edit.status })
  if (after > before) refuseOverCeiling(account, after)
  const budgetWords = daily ? `, ${moneyWords(account, Number(row.campaignBudget?.amountMicros ?? 0) || 0)} a day` : ''
  return {
    service: 'campaigns',
    operations: [{ update: { resourceName: `customers/${target.customerId}/campaigns/${campaignId}`, status: edit.status }, updateMask: 'status' }],
    preview: {
      summary: `${on ? 'Switch on' : 'Pause'} the campaign ${campaign.name ?? ''}.`.replace(' .', '.'),
      before: `${on ? 'Paused' : 'On'}${budgetWords}`,
      after: `${on ? 'On' : 'Paused'}${budgetWords}`,
      warnings: daily ? [] : ['Its budget is not a daily one, so it is not counted in the daily figure'],
      spendChange: spendSentence(account, before, after),
      confirmWord: on ? account.confirmWord : null,
    },
    confirm: async () => (await searchGoogleAds({ ...target, query: `SELECT campaign.id, campaign.status FROM campaign WHERE campaign.id = ${campaignId}` }))[0]?.campaign?.status === edit.status,
  }
}

async function planSetAdGroupStatus(account: AdsAccount, target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'setAdGroupStatus' }>): Promise<EditPlan> {
  const adGroupId = digits(edit.adGroupId)
  if (edit.status !== 'ENABLED' && edit.status !== 'PAUSED') throw new EditRefused('That change could not be read')
  const query = `SELECT ad_group.id, ad_group.name, ad_group.status, campaign.id, campaign.name, campaign.status FROM ad_group WHERE ad_group.id = ${adGroupId}`
  const row = (await searchGoogleAds({ ...target, query }))[0]
  if (!row) throw new EditRefused('That ad group is not in this account')
  if (row.adGroup?.status === 'REMOVED' || row.campaign?.status === 'REMOVED') throw new EditRefused('That ad group has been removed, so it cannot be changed here')
  const on = edit.status === 'ENABLED'
  if (row.adGroup?.status === edit.status) throw new EditRefused(on ? 'That ad group is already switched on' : 'That ad group is already paused')
  return {
    service: 'adGroups',
    operations: [{ update: { resourceName: `customers/${target.customerId}/adGroups/${adGroupId}`, status: edit.status }, updateMask: 'status' }],
    preview: {
      summary: `${on ? 'Switch on' : 'Pause'} the ad group ${row.adGroup?.name ?? ''} in ${row.campaign?.name ?? 'its campaign'}.`.replace('  ', ' '),
      before: on ? 'Paused' : 'On',
      after: on ? 'On' : 'Paused',
      warnings: on && row.campaign?.status !== 'ENABLED' ? ['Its campaign is paused, so this ad group will not show until the campaign is switched on'] : [],
      spendChange: on ? 'No budget changes. Its campaign can spend more of its daily budget once this ad group is on.' : 'No budget changes. Its campaign has one ad group fewer to spend its daily budget on.',
      confirmWord: on ? account.confirmWord : null,
    },
    confirm: async () => (await searchGoogleAds({ ...target, query }))[0]?.adGroup?.status === edit.status,
  }
}

const BUDGET_FLOOR_MICROS = 1_000_000
const BUDGET_MAX_TIMES = 10

async function planSetCampaignBudget(account: AdsAccount, target: GoogleAdsTarget, edit: Extract<AdsEdit, { kind: 'setCampaignBudget' }>): Promise<EditPlan> {
  const campaignId = digits(edit.campaignId)
  const rows = await readCampaigns(target)
  const row = findCampaign(rows, campaignId)
  const budget = row.campaignBudget
  // The budget's own id, taken from Google's name for it and only as digits under this customer.
  const budgetId = budget?.resourceName?.match(/^customers\/(\d{10})\/campaignBudgets\/(\d{1,20})$/)
  if (!budget || !budgetEditable(budget) || !budgetId || budgetId[1] !== target.customerId) {
    throw new EditRefused('That budget is shared with another campaign or is not a daily budget, so it cannot be changed here')
  }
  const currentMicros = Number(budget.amountMicros)
  const newMicros = Math.round(edit.dailyBudget * 100) * 10_000
  if (!Number.isSafeInteger(currentMicros) || !Number.isSafeInteger(newMicros)) throw new EditRefused('That change could not be read')
  if (newMicros === currentMicros) throw new EditRefused('That is the budget as it already stands, so nothing would change')
  if (newMicros < BUDGET_FLOOR_MICROS) throw new EditRefused(`A daily budget cannot go below ${moneyWords(account, BUDGET_FLOOR_MICROS)} here. Pause the campaign instead`)
  if (newMicros > currentMicros * BUDGET_MAX_TIMES) {
    throw new EditRefused(`That is more than ten times the budget as it stands (${moneyWords(account, currentMicros)} a day). Raise it in smaller steps`)
  }
  const raising = newMicros > currentMicros
  const before = dailySpendMicros(rows)
  const after = dailySpendMicros(rows, { campaignId, amountMicros: newMicros })
  if (after > before) refuseOverCeiling(account, after)
  const resourceName = `customers/${target.customerId}/campaignBudgets/${budgetId[2]}`
  return {
    service: 'campaignBudgets',
    operations: [{ update: { resourceName, amountMicros: String(newMicros) }, updateMask: 'amount_micros' }],
    preview: {
      summary: `${raising ? 'Raise' : 'Lower'} the daily budget of the campaign ${row.campaign?.name ?? ''}.`.replace(' .', '.'),
      before: `${moneyWords(account, currentMicros)} a day`,
      after: `${moneyWords(account, newMicros)} a day`,
      warnings: raising ? ['Google can spend up to twice the daily budget on a busy day, and evens it out over the month'] : [],
      spendChange:
        row.campaign?.status === 'ENABLED'
          ? spendSentence(account, before, after)
          : `This campaign is paused, so nothing changes until it is switched on. It could then spend up to ${moneyWords(account, newMicros)} a day.`,
      confirmWord: raising ? account.confirmWord : null,
    },
    confirm: async () => {
      const read = await searchGoogleAds({ ...target, query: `SELECT campaign_budget.id, campaign_budget.amount_micros FROM campaign_budget WHERE campaign_budget.id = ${budgetId[2]}` })
      return Number(read[0]?.campaignBudget?.amountMicros) === newMicros
    },
  }
}

function planKind(account: AdsAccount, target: GoogleAdsTarget, edit: AdsEdit): Promise<EditPlan> {
  switch (edit.kind) {
    case 'addKeyword':
      return planAddKeyword(target, edit)
    case 'replaceKeyword':
      return planReplaceKeyword(target, edit)
    case 'setKeywordStatus':
      return planSetKeywordStatus(target, edit)
    case 'removeKeyword':
      return planRemoveKeyword(target, edit)
    case 'addNegative':
      return planAddNegative(account, target, edit)
    case 'setAdFinalUrl':
      return planSetAdFinalUrl(account, target, edit)
    case 'setCampaignStatus':
      return planSetCampaignStatus(account, target, edit)
    case 'setAdGroupStatus':
      return planSetAdGroupStatus(account, target, edit)
    case 'setCampaignBudget':
      return planSetCampaignBudget(account, target, edit)
  }
}

async function plan(account: AdsAccount, target: GoogleAdsTarget, edit: AdsEdit): Promise<EditPlan & { preview: AdsEditPreview }> {
  const planned = await planKind(account, target, edit)
  return { ...planned, preview: { spendChange: null, confirmWord: null, ...planned.preview } }
}

const REFUSALS: [RegExp, string][] = [
  [/^(policyViolationError|policyFindingError)\./, 'Google says this breaks one of its ad policies, so it was not made'],
  [/^criterionError\.(INVALID_KEYWORD_TEXT|KEYWORD_HAS_INVALID_CHARS|KEYWORD_TEXT_TOO_LONG|KEYWORD_HAS_TOO_MANY_WORDS)$/, 'Google does not accept that keyword text'],
  [/^(urlFieldError|adError)\./, 'Google does not accept that landing page for this ad'],
  [/^(criterionError|adGroupCriterionError|campaignCriterionError)\./, 'Google did not accept that keyword change'],
  [/^resourceCountLimitExceededError\./, 'This account has reached a Google limit, so nothing more can be added here'],
  [/^campaignBudgetError\./, 'Google did not accept that budget'],
  [/^(campaignError|adGroupError|rangeError)\./, 'Google did not accept that change'],
  [/^(mutateError|requestError|fieldError|fieldMaskError|operationAccessDeniedError)\./, 'Google did not accept that change'],
]

/** The sentence for a failed edit. Google's own wording never leaves the server log. */
export function editErrorMessage(err: unknown): string {
  if (err instanceof EditRefused) return err.sentence
  if (err instanceof GoogleAdsError && err.kind === 'failed') {
    for (const [pattern, sentence] of REFUSALS) if (err.codes.some(code => pattern.test(code))) return sentence
  }
  return adsErrorMessage(err)
}

/** Parses the edit again and resolves the account, whatever the caller already did. */
function begin(key: string, edit: AdsEdit): { account: AdsAccount; target: GoogleAdsTarget; edit: AdsEdit } {
  const account = findAdsAccount(key)
  if (!account) throw new EditRefused('Unknown account')
  const parsed = adsEditSchema.safeParse(edit)
  if (!parsed.success) throw new EditRefused('That change could not be read')
  return { account, target: adsTarget(account), edit: parsed.data }
}

function fail(err: unknown): { ok: false; error: string } {
  if (!(err instanceof GoogleAdsError) && !(err instanceof EditRefused)) console.error('[ads-edit] failed:', err instanceof Error ? err.message : 'unknown error')
  return { ok: false, error: editErrorMessage(err) }
}

/** What the edit would do, checked by Google with validateOnly. Changes nothing. */
export async function previewAdsEdit(key: string, edit: AdsEdit): Promise<AdsResult<AdsEditPreview>> {
  try {
    const { account, target, edit: checked } = begin(key, edit)
    const planned = await plan(account, target, checked)
    await mutateGoogleAds(target, planned.service, planned.operations, true)
    return { ok: true, data: planned.preview }
  } catch (err) {
    return fail(err)
  }
}

const UNSURE = 'Google did not answer, so this change may or may not have gone through. Look at the Changes tab in a few minutes before trying again'

// One change per account at a time within this server instance, so a double click cannot send the same edit twice.
const applying = new Set<string>()

const STALE = 'This changed since you checked it. Check it again.'

/**
 * Refuses a confirmation that is not for the account as it now stands, or that lacks the word the
 * preview asked for. Both are judged against the fresh plan, never against what the browser says was asked.
 */
function refuseUnconfirmed(preview: AdsEditPreview, confirmation: AdsEditConfirmation): void {
  if (confirmation.before !== preview.before) throw new EditRefused(STALE)
  if (preview.confirmWord === null) return
  const typed = (confirmation.word ?? '').trim().toLowerCase()
  if (typed === '') throw new EditRefused(`Type ${preview.confirmWord} to confirm this change`)
  if (typed !== preview.confirmWord.toLowerCase()) throw new EditRefused(`That is not the word. Type ${preview.confirmWord} to confirm this change`)
}

/**
 * Plans again from the account as it is now, checks the confirmation against that plan, has Google
 * validate it, makes the change, then reads it back.
 */
export async function applyAdsEdit(key: string, edit: AdsEdit, confirmation: AdsEditConfirmation): Promise<AdsResult<AdsEditReceipt>> {
  if (applying.has(key)) return { ok: false, error: 'Another change to this account is still going through. Try again in a moment' }
  applying.add(key)
  try {
    const { account, target, edit: checked } = begin(key, edit)
    const planned = await plan(account, target, checked)
    refuseUnconfirmed(planned.preview, confirmation)
    await mutateGoogleAds(target, planned.service, planned.operations, true)
    let created: string[]
    try {
      created = await mutateGoogleAds(target, planned.service, planned.operations, false)
    } catch (err) {
      // No answer, or a server error with no reason: Google may have made the change all the same.
      if (err instanceof GoogleAdsError && err.kind === 'failed' && err.codes.every(code => code.startsWith('internalError.'))) {
        try {
          clearAdsCache()
        } catch {
          // Outside a Server Action there is no cache to clear.
        }
        return { ok: false, error: UNSURE }
      }
      throw err
    }
    const appliedAt = new Date().toISOString()
    console.log(`[ads-edit] applied ${checked.kind} on ${account.key}: ${planned.preview.summary}`)

    // From here the change is made. Nothing below may turn that into an error that invites a second try.
    const confirmed = await planned.confirm(created).catch(() => false)
    try {
      clearAdsCache()
    } catch {
      // Outside a Server Action there is no cache to clear.
    }
    const warnings = confirmed ? planned.preview.warnings : [...planned.preview.warnings, 'Google accepted the change, but reading it back did not show it yet. Check the Changes tab before trying again']
    return { ok: true, data: { ...planned.preview, warnings, appliedAt, verified: confirmed } }
  } catch (err) {
    return fail(err)
  } finally {
    applying.delete(key)
  }
}
