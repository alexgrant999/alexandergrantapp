import { z } from 'zod'
import { ADS_RANGES, ADS_TABS } from '@/types/ads'

// These read URL values, where a missing or mistyped one should land on the default page, not an error.
export const adsRangeSchema = z.enum(ADS_RANGES).catch('7d')

export const adsTabSchema = z.enum(ADS_TABS).catch('summary')

/** The shape of an account key only. Whether the account exists is the service's answer ("Unknown account"). */
export const adsAccountKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{0,39}$/)

const digits = z.string().regex(/^\d{1,20}$/)

/** A campaign or ad group id from the address. Anything else reads as no selection. */
export const adsScopeIdSchema = digits
const matchType = z.enum(['EXACT', 'PHRASE', 'BROAD'])

export const KEYWORD_MAX_CHARS = 80
export const KEYWORD_MAX_WORDS = 10

/**
 * Keyword text as Google takes it: up to 80 characters and 10 words. Letters, digits and spaces in
 * any language, plus the few symbols Google keeps (& ' . - + # / : _ $). Everything else it either
 * refuses (! @ % , * ^ = ; ~ ? < > | \ and brackets of every kind) or reads as match type syntax
 * (quotes and square brackets), so none of it gets through. A leading minus would read as a negative.
 */
export const adsKeywordTextSchema = z
  .string()
  .transform(text => text.normalize('NFC').trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(1)
      .max(KEYWORD_MAX_CHARS)
      .regex(/^[\p{L}\p{M}\p{N} &'.\-+#/:_$]+$/u)
      .refine(text => /[\p{L}\p{N}]/u.test(text) && !text.startsWith('-'))
      .refine(text => text.split(' ').length <= KEYWORD_MAX_WORDS),
  )

/** A plain https address: no sign-in part, no port, no fragment, and none of the braces a tracking template uses. */
export const adsFinalUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(value => {
    if (/[\s{}<>"\\^`|]/.test(value) || !URL.canParse(value)) return false
    const url = new URL(value)
    return url.protocol === 'https:' && url.username === '' && url.password === '' && url.port === '' && url.hash === '' && !value.includes('#') && url.hostname.includes('.')
  })

/** A daily budget in whole currency units, to the cent. The service sets the real floor and ceiling against the live budget. */
export const adsDailyBudgetSchema = z
  .number()
  .positive()
  .max(100_000)
  .refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6)

/** Matches AdsEdit in src/types/ads.ts exactly. Unknown keys are refused, so nothing else rides along. */
export const adsEditSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('addKeyword'), adGroupId: digits, text: adsKeywordTextSchema, matchType }),
  z.strictObject({ kind: z.literal('replaceKeyword'), adGroupId: digits, keywordId: digits, text: adsKeywordTextSchema, matchType }),
  z.strictObject({ kind: z.literal('setKeywordStatus'), adGroupId: digits, keywordId: digits, status: z.enum(['ENABLED', 'PAUSED']) }),
  z.strictObject({ kind: z.literal('removeKeyword'), adGroupId: digits, keywordId: digits }),
  z.strictObject({ kind: z.literal('addNegative'), scope: z.enum(['adGroup', 'campaign']), scopeId: digits, text: adsKeywordTextSchema, matchType }),
  z.strictObject({ kind: z.literal('setAdFinalUrl'), adGroupId: digits, adId: digits, finalUrl: adsFinalUrlSchema }),
  z.strictObject({ kind: z.literal('setCampaignStatus'), campaignId: digits, status: z.enum(['ENABLED', 'PAUSED']) }),
  z.strictObject({ kind: z.literal('setAdGroupStatus'), adGroupId: digits, status: z.enum(['ENABLED', 'PAUSED']) }),
  z.strictObject({ kind: z.literal('setCampaignBudget'), campaignId: digits, dailyBudget: adsDailyBudgetSchema }),
])

/** What comes back with a confirmation: the preview's own `before`, and the word that was typed when one was asked for. */
export const adsEditConfirmationSchema = z.strictObject({ before: z.string().max(2100).nullable(), word: z.string().max(40).nullable() })
