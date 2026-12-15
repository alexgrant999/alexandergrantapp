'use client'
import Link from 'next/link'
import { createContext, useContext, useEffect, useRef, useState, useTransition } from 'react'
import { applyAdsEditAction, previewAdsEditAction } from '@/app/dashboard/ads/actions'
import { KEYWORD_MAX_CHARS, KEYWORD_MAX_WORDS, adsKeywordTextSchema } from '@/lib/validators/ads'
import type { AdsEdit, AdsEditPreview, AdsEditReceipt, AdsMatchType } from '@/types/ads'
import { customerId, money, when } from './format'
import { adsHref, type AdsNav } from './params'
import { FIELD, FOCUS, LABEL, LINK, MUTED, TEXT, TONE } from './ui'

/** What a button asks to change, with the names the form needs to describe it. Plain data, so server-rendered tables can pass it. */
export type EditIntent =
  | { kind: 'addKeyword'; adGroupId: string; adGroupName: string; text: string; matchType: AdsMatchType }
  | { kind: 'replaceKeyword'; adGroupId: string; keywordId: string; text: string; matchType: AdsMatchType }
  | { kind: 'setKeywordStatus'; adGroupId: string; keywordId: string; text: string; status: 'ENABLED' | 'PAUSED' }
  | { kind: 'removeKeyword'; adGroupId: string; keywordId: string; text: string }
  | { kind: 'addNegative'; adGroupId: string; adGroupName: string; campaignId: string; campaignName: string; text: string }
  | { kind: 'setAdFinalUrl'; adGroupId: string; adId: string; adGroupName: string; finalUrl: string }
  | { kind: 'setCampaignStatus'; campaignId: string; campaignName: string; status: 'ENABLED' | 'PAUSED' }
  | { kind: 'setAdGroupStatus'; adGroupId: string; adGroupName: string; status: 'ENABLED' | 'PAUSED' }
  /** dailyBudget is the current one, which the form starts from. */
  | { kind: 'setCampaignBudget'; campaignId: string; campaignName: string; dailyBudget: number }

type Step =
  | { name: 'form' }
  | { name: 'confirm'; edit: AdsEdit; preview: AdsEditPreview }
  | { name: 'done'; receipt: AdsEditReceipt }

interface Account {
  key: string
  name: string
  customerId: string
  /** Shown beside the budget field when given. */
  currency?: string
}

const MATCH_OPTIONS: [AdsMatchType, string][] = [
  ['EXACT', 'Exact: this search and very close wordings'],
  ['PHRASE', 'Phrase: searches that include this meaning'],
  ['BROAD', 'Broad: anything Google thinks is related'],
]

// Google matches a negative literally: no close wordings, no plurals, nothing it thinks is related.
const NEGATIVE_MATCH_OPTIONS: [AdsMatchType, string][] = [
  ['EXACT', 'Exact: blocks only this search, word for word'],
  ['PHRASE', 'Phrase: blocks searches that contain this phrase, in this order'],
  ['BROAD', 'Broad: blocks searches that contain all of these words, in any order'],
]

const PRIMARY = `inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-[#8b85ff] px-4 text-sm font-semibold text-[#0a0a0f] transition-opacity hover:opacity-90 aria-disabled:cursor-progress aria-disabled:opacity-60 ${FOCUS} focus-visible:ring-offset-2 focus-visible:ring-offset-[#16161f]`
const QUIET = `inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-[#1e1e2e] px-4 text-sm font-semibold text-[#e8e8f0] transition-colors hover:bg-[#252535] ${FOCUS}`

function title(intent: EditIntent): string {
  switch (intent.kind) {
    case 'addKeyword': return `Add a keyword to ${intent.adGroupName}`
    case 'replaceKeyword': return `Edit the keyword "${intent.text}"`
    case 'setKeywordStatus': return intent.status === 'PAUSED' ? `Pause the keyword "${intent.text}"` : `Switch the keyword "${intent.text}" back on`
    case 'removeKeyword': return `Remove the keyword "${intent.text}"`
    case 'addNegative': return 'Stop ads showing for a search'
    case 'setAdFinalUrl': return `Change where the ad in ${intent.adGroupName} sends people`
    case 'setCampaignStatus': return intent.status === 'PAUSED' ? `Pause the campaign ${intent.campaignName}` : `Switch on the campaign ${intent.campaignName}`
    case 'setAdGroupStatus': return intent.status === 'PAUSED' ? `Pause the ad group ${intent.adGroupName}` : `Switch on the ad group ${intent.adGroupName}`
    case 'setCampaignBudget': return `Change the daily budget of ${intent.campaignName}`
  }
}

/** The last button before Google is changed says what it does and where. */
function confirmLabel(edit: AdsEdit, accountName: string): string {
  switch (edit.kind) {
    case 'addKeyword': return `Add keyword in ${accountName}`
    case 'replaceKeyword': return `Replace keyword in ${accountName}`
    case 'setKeywordStatus': return edit.status === 'PAUSED' ? `Pause keyword in ${accountName}` : `Switch keyword on in ${accountName}`
    case 'removeKeyword': return `Remove keyword in ${accountName}`
    case 'addNegative': return `Exclude from this ${edit.scope === 'campaign' ? 'campaign' : 'ad group'} in ${accountName}`
    case 'setAdFinalUrl': return `Change ad destination in ${accountName}`
    case 'setCampaignStatus': return edit.status === 'PAUSED' ? `Pause campaign in ${accountName}` : `Switch on campaign in ${accountName}`
    case 'setAdGroupStatus': return edit.status === 'PAUSED' ? `Pause ad group in ${accountName}` : `Switch on ad group in ${accountName}`
    case 'setCampaignBudget': return `Change daily budget in ${accountName}`
  }
}

function hasFields(intent: EditIntent): boolean {
  return intent.kind !== 'setKeywordStatus' && intent.kind !== 'removeKeyword' && intent.kind !== 'setCampaignStatus' && intent.kind !== 'setAdGroupStatus'
}

/** The amount as typed ("25", "25.50", "$1,250"), null when it is not an amount of money. */
function readAmount(typed: string): number | null {
  const tidy = typed.trim().replace(/^\$/, '').replace(/,/g, '')
  return /^\d+(\.\d{1,2})?$/.test(tidy) ? Number(tidy) : null
}

/** Why the typed budget cannot be checked, or null when it can. The floor, the ceiling and any account limit are the service's to refuse. */
function budgetProblem(typed: string, current: number): string | null {
  const amount = readAmount(typed)
  if (amount === null || amount <= 0) return 'Type the new daily budget as an amount, for example 25 or 25.50.'
  if (amount === current) return 'That is the daily budget it already has.'
  return null
}

function toEdit(intent: EditIntent, data: FormData | null): AdsEdit {
  const text = String(data?.get('text') ?? '').trim()
  const matchType = MATCH_OPTIONS.find(([value]) => value === data?.get('matchType'))?.[0] ?? 'PHRASE'
  switch (intent.kind) {
    case 'addKeyword':
      return { kind: 'addKeyword', adGroupId: intent.adGroupId, text, matchType }
    case 'replaceKeyword':
      return { kind: 'replaceKeyword', adGroupId: intent.adGroupId, keywordId: intent.keywordId, text, matchType }
    case 'setKeywordStatus':
      return { kind: 'setKeywordStatus', adGroupId: intent.adGroupId, keywordId: intent.keywordId, status: intent.status }
    case 'removeKeyword':
      return { kind: 'removeKeyword', adGroupId: intent.adGroupId, keywordId: intent.keywordId }
    case 'addNegative': {
      const wide = data?.get('scope') === 'campaign'
      return { kind: 'addNegative', scope: wide ? 'campaign' : 'adGroup', scopeId: wide ? intent.campaignId : intent.adGroupId, text, matchType }
    }
    case 'setAdFinalUrl':
      return { kind: 'setAdFinalUrl', adGroupId: intent.adGroupId, adId: intent.adId, finalUrl: String(data?.get('finalUrl') ?? '').trim() }
    case 'setCampaignStatus':
      return { kind: 'setCampaignStatus', campaignId: intent.campaignId, status: intent.status }
    case 'setAdGroupStatus':
      return { kind: 'setAdGroupStatus', adGroupId: intent.adGroupId, status: intent.status }
    case 'setCampaignBudget':
      return { kind: 'setCampaignBudget', campaignId: intent.campaignId, dailyBudget: readAmount(String(data?.get('dailyBudget') ?? '')) ?? intent.dailyBudget }
  }
}

// The characters adsKeywordTextSchema refuses, kept in step with it so the dialog can name them.
const REFUSED = /[^\p{L}\p{M}\p{N} &'.\-+#/:_$]/gu

function refusedIn(text: string): string[] {
  return [...new Set(text.normalize('NFC').match(REFUSED) ?? [])]
}

/** A search as typed, made into text Google takes as a keyword: refused characters become spaces, then it is cut to the limits. */
function cleanKeyword(text: string): string {
  const words = text.normalize('NFC').replace(REFUSED, ' ').trim().replace(/^-+/, '').split(/\s+/).filter(Boolean)
  return words.slice(0, KEYWORD_MAX_WORDS).join(' ').slice(0, KEYWORD_MAX_CHARS).trim()
}

/** Why this text would be turned away, in a sentence, or null when it is fine. The server checks again. */
function keywordProblem(text: string): string | null {
  if (adsKeywordTextSchema.safeParse(text).success) return null
  const refused = refusedIn(text)
  if (refused.length > 0) return `Google does not take ${refused.length === 1 ? 'this character' : 'these characters'} in a keyword: ${refused.join(' ')}. Take ${refused.length === 1 ? 'it' : 'them'} out and check again.`
  const tidy = text.trim().replace(/\s+/g, ' ')
  if (tidy.split(' ').length > KEYWORD_MAX_WORDS) return `A keyword can have ${KEYWORD_MAX_WORDS} words at most.`
  if (tidy.length > KEYWORD_MAX_CHARS) return `A keyword can have ${KEYWORD_MAX_CHARS} characters at most.`
  if (tidy.startsWith('-')) return 'A keyword cannot start with a minus sign.'
  return 'A keyword needs at least one letter or number.'
}

const EditContext = createContext<((intent: EditIntent) => void) | null>(null)

/**
 * Holds the one edit dialog for a tab. It lives above the tables so the receipt stays on screen when the
 * refreshed table no longer has the row, or the button, the change started from.
 */
export function EditProvider({ account, nav, children }: { account: Account; nav?: AdsNav; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const [intent, setIntent] = useState<EditIntent | null>(null)
  const [run, setRun] = useState(0)
  const [step, setStep] = useState<Step>({ name: 'form' })
  const [error, setError] = useState('')
  // What has been typed into the confirm word field, emptied with every new check.
  const [word, setWord] = useState('')
  const [pending, startTransition] = useTransition()
  // Which opening of the dialog is on screen, so an answer for an earlier one is dropped.
  const current = useRef(0)

  // The button that had focus is gone once the step changes, so focus moves to the dialog itself, never onto Confirm.
  // Coming back to the form, it goes to the first field.
  useEffect(() => {
    if (step.name !== 'form') dialog.current?.focus()
    else form.current?.querySelector<HTMLElement>('input:not([type=radio]), select')?.focus()
  }, [step])

  function preview(edit: AdsEdit) {
    setError('')
    setWord('')
    const asked = current.current
    startTransition(async () => {
      const result = await previewAdsEditAction(account.key, edit)
      if (asked !== current.current) return
      if (result.ok) setStep({ name: 'confirm', edit, preview: result.data })
      else setError(result.error)
    })
  }

  function apply(edit: AdsEdit, checked: AdsEditPreview) {
    setError('')
    startTransition(async () => {
      const result = await applyAdsEditAction(account.key, edit, { before: checked.before, word: checked.confirmWord === null ? null : word.trim() })
      if (result.ok) setStep({ name: 'done', receipt: result.data })
      else setError(result.error)
    })
  }

  function open(next: EditIntent) {
    current.current += 1
    setIntent(next)
    setRun(count => count + 1)
    setStep({ name: 'form' })
    setError('')
    dialog.current?.showModal()
    if (!hasFields(next)) preview(toEdit(next, null))
  }

  const close = () => dialog.current?.close()

  function backToEdit() {
    if (pending) return
    setError('')
    setStep({ name: 'form' })
  }

  return (
    <EditContext.Provider value={open}>
      {children}
      <dialog
        ref={dialog}
        tabIndex={-1}
        aria-labelledby="ads-edit-title"
        onCancel={event => {
          if (pending) event.preventDefault()
        }}
        className={`m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-[#1e1e2e] bg-[#16161f] p-6 outline-none backdrop:bg-[#0a0a0f]/80 ${TEXT}`}
      >
        {intent && (
          <>
            <h2 id="ads-edit-title" className="text-lg font-semibold break-words">{title(intent)}</h2>

            {/* The form stays mounted through the confirm step, hidden, so Back to edit finds the draft as it was left. */}
            {step.name !== 'done' && hasFields(intent) && (
              <form
                key={run}
                ref={form}
                className={`mt-4 flex-col gap-4 ${step.name === 'form' ? 'flex' : 'hidden'}`}
                onSubmit={event => {
                  event.preventDefault()
                  if (pending) return
                  const data = new FormData(event.currentTarget)
                  const edit = toEdit(intent, data)
                  const problem =
                    intent.kind === 'setCampaignBudget' ? budgetProblem(String(data.get('dailyBudget') ?? ''), intent.dailyBudget) : 'text' in edit ? keywordProblem(edit.text) : null
                  if (problem) setError(problem)
                  else preview(edit)
                }}
              >
                <Fields intent={intent} currency={account.currency} />
                <p className={`text-sm ${MUTED}`}>Next, Google checks this and shows what it would do. Nothing changes until you confirm.</p>
                <Problem error={step.name === 'form' ? error : ''} unchanged />
                <div className="flex flex-wrap gap-3">
                  <button type="submit" aria-disabled={pending} className={PRIMARY}>{pending ? 'Checking with Google…' : 'Check with Google'}</button>
                  <button type="button" onClick={close} className={QUIET}>Cancel</button>
                </div>
              </form>
            )}

            {step.name === 'form' && !hasFields(intent) && (
              <div className="mt-4 flex flex-col gap-4">
                <p className={`text-sm ${MUTED}`} role="status">{pending ? 'Checking with Google. Nothing has changed.' : ''}</p>
                <Problem error={error} unchanged />
                <div className="flex flex-wrap gap-3">
                  {error && !pending && <button type="button" onClick={() => preview(toEdit(intent, null))} className={PRIMARY}>Try again</button>}
                  <button type="button" onClick={close} className={QUIET}>Cancel</button>
                </div>
              </div>
            )}

            {step.name === 'confirm' && (
              <ConfirmStep
                account={account}
                step={step}
                word={word}
                onWord={setWord}
                error={error}
                pending={pending}
                label={confirmLabel(step.edit, account.name)}
                onApply={() => apply(step.edit, step.preview)}
                onCheckAgain={() => preview(step.edit)}
                onBack={hasFields(intent) ? backToEdit : null}
                onCancel={close}
              />
            )}

            {step.name === 'done' && (
              <div className="mt-4 flex flex-col gap-4">
                {step.receipt.verified ? (
                  <p className={`text-sm font-semibold ${TONE.good}`} role="status">
                    Done. Google accepted this in {account.name} on {when(step.receipt.appliedAt)}, New York time.
                  </p>
                ) : (
                  <p className={`text-sm font-semibold ${TONE.waiting}`} role="status">
                    Google accepted the change. It has not shown up in a read yet.
                  </p>
                )}
                <Outcome preview={step.receipt} labels={step.receipt.verified ? ['Before', 'Now'] : ['Before', 'Asked for']} />
                {step.receipt.warnings.length > 0 && (
                  <ul className={`flex flex-col gap-1 text-sm ${TONE.waiting}`}>
                    {step.receipt.warnings.map(warning => <li key={warning}>{warning}</li>)}
                  </ul>
                )}
                <p className={`text-sm ${MUTED}`}>
                  {step.receipt.verified
                    ? 'The figures behind this have been read again, so the table shows the change.'
                    : `Google took it in ${account.name} on ${when(step.receipt.appliedAt)}, New York time, but reading the account back did not show it. The table may still show the old state. The Changes tab lists it once Google has recorded it.`}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" onClick={close} className={QUIET}>Close</button>
                  {!step.receipt.verified && (
                    <Link
                      href={adsHref({ accountKey: account.key, range: nav?.range ?? '7d', tab: 'changes', scope: nav?.scope })}
                      onClick={close}
                      className={`inline-flex min-h-11 items-center text-sm ${LINK}`}
                    >
                      Open the Changes tab
                    </Link>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </dialog>
    </EditContext.Provider>
  )
}

/** The last look before Google is changed: whose account, what changes, what it does to spending, and the typed word when the account asks for one. */
function ConfirmStep({
  account,
  step,
  word,
  onWord,
  error,
  pending,
  label,
  onApply,
  onCheckAgain,
  onBack,
  onCancel,
}: {
  account: Account
  step: { edit: AdsEdit; preview: AdsEditPreview }
  word: string
  onWord: (word: string) => void
  error: string
  pending: boolean
  label: string
  onApply: () => void
  onCheckAgain: () => void
  /** Null when the change has no form to go back to. */
  onBack: (() => void) | null
  onCancel: () => void
}) {
  const { confirmWord } = step.preview
  const typed = confirmWord === null || word.trim().toLowerCase() === confirmWord.trim().toLowerCase()
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="rounded-xl border border-[#d9b87a] px-4 py-3">
        <p className={`text-sm ${TONE.waiting}`}>This will change the Google Ads account</p>
        <p className="mt-0.5 text-xl font-bold break-words">{account.name}</p>
        <p className={`text-sm ${MUTED}`}>Account {customerId(account.customerId)}</p>
      </div>
      <Outcome preview={step.preview} />
      {step.preview.warnings.length > 0 && (
        <ul className={`flex flex-col gap-1 text-sm ${TONE.waiting}`}>
          {step.preview.warnings.map(warning => <li key={warning}>{warning}</li>)}
        </ul>
      )}
      <p className={`text-sm ${MUTED}`}>Google has checked this and changed nothing yet.</p>
      {confirmWord !== null && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Type {confirmWord} to confirm</span>
          <input
            type="text"
            value={word}
            onChange={event => onWord(event.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby="ads-edit-word-why"
            className={`${FIELD} sm:max-w-xs`}
          />
          <span id="ads-edit-word-why" className={`text-sm ${MUTED}`}>This lets a client&apos;s account spend more, so it asks for the name first.</span>
        </label>
      )}
      <Problem error={error} />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          aria-disabled={pending || !typed}
          onClick={() => {
            if (!pending && typed) onApply()
          }}
          className={typed ? PRIMARY : PRIMARY.replace('aria-disabled:cursor-progress', 'aria-disabled:cursor-not-allowed')}
        >
          {pending ? 'Sending to Google…' : label}
        </button>
        {error && !pending && <button type="button" onClick={onCheckAgain} className={QUIET}>Check it again</button>}
        {onBack && <button type="button" onClick={onBack} className={QUIET}>Back to edit</button>}
        <button
          type="button"
          onClick={() => {
            if (!pending) onCancel()
          }}
          className={QUIET}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

/** The service's own sentence. unchanged is for the steps where nothing has been sent yet, so a refusal reads as one. */
function Problem({ error, unchanged = false }: { error: string; unchanged?: boolean }) {
  return (
    <p className={`text-sm empty:-mt-4 ${TONE.bad}`} aria-live="assertive">
      {error && unchanged && <span className="block font-semibold">Google Ads was not changed.</span>}
      {error}
    </p>
  )
}

function Outcome({ preview, labels = ['Now', 'After'] }: { preview: AdsEditPreview; labels?: [string, string] }) {
  return (
    <div>
      <p className="text-sm font-medium break-words">{preview.summary}</p>
      {(preview.before !== null || preview.after !== null) && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {preview.before !== null && (
            <>
              <dt className={MUTED}>{labels[0]}</dt>
              <dd className="break-words">{preview.before}</dd>
            </>
          )}
          {preview.after !== null && (
            <>
              <dt className={MUTED}>{labels[1]}</dt>
              <dd className="break-words">{preview.after}</dd>
            </>
          )}
        </dl>
      )}
      {preview.spendChange !== null && (
        <p className="mt-3 border-t border-[#1e1e2e] pt-3 text-sm break-words">
          <span className={`block ${MUTED}`}>What this does to spending</span>
          {preview.spendChange}
        </p>
      )}
    </div>
  )
}

function Fields({ intent, currency }: { intent: EditIntent; currency?: string }) {
  if (intent.kind === 'setCampaignBudget') {
    return (
      <>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">New daily budget{currency ? `, in ${currency}` : ''}</span>
          <input name="dailyBudget" type="text" inputMode="decimal" required autoFocus defaultValue={intent.dailyBudget.toFixed(2)} autoComplete="off" aria-describedby="ads-edit-budget-now" className={`${FIELD} tabular-nums sm:max-w-[12rem]`} />
        </label>
        <p id="ads-edit-budget-now" className={`-mt-2 text-sm ${MUTED}`}>
          It is {currency ? money(intent.dailyBudget, currency) : intent.dailyBudget.toFixed(2)} a day now. Google treats this as an average: it can spend up to twice as much on a busy day and less on a quiet one.
        </p>
      </>
    )
  }
  if (intent.kind === 'setAdFinalUrl') {
    return (
      <>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Page this ad should send people to</span>
          <input name="finalUrl" type="url" required autoFocus defaultValue={intent.finalUrl} placeholder="https://" autoComplete="off" className={FIELD} />
        </label>
        <p className={`text-sm ${TONE.waiting}`}>Google reviews the ad again after this, and it may stop showing until the review is done.</p>
      </>
    )
  }
  if (intent.kind === 'setKeywordStatus' || intent.kind === 'removeKeyword' || intent.kind === 'setCampaignStatus' || intent.kind === 'setAdGroupStatus') return null

  const negative = intent.kind === 'addNegative'
  const left = refusedIn(intent.text)
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{negative ? 'Search to exclude' : 'Keyword'}</span>
        <input name="text" type="text" required autoFocus maxLength={KEYWORD_MAX_CHARS} defaultValue={cleanKeyword(intent.text)} autoComplete="off" className={FIELD} />
      </label>
      {left.length > 0 && (
        <p className={`-mt-2 text-sm ${MUTED}`}>
          The search as typed was &quot;{intent.text}&quot;. Google does not take {left.join(' ')} in a keyword, so {left.length === 1 ? 'it was' : 'they were'} left out.
        </p>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{negative ? 'Which searches to block' : 'How closely a search has to match'}</span>
        <select name="matchType" defaultValue={negative ? 'EXACT' : intent.matchType} className={`${FIELD} cursor-pointer`}>
          {(negative ? NEGATIVE_MATCH_OPTIONS : MATCH_OPTIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {negative && (
        <p className={`-mt-2 text-sm ${MUTED}`}>Google reads an exclusion literally. Plurals and other close wordings of it still get through, so exclude those separately if they matter.</p>
      )}
      {negative && (
        <fieldset className="flex flex-col gap-1">
          <legend className={`mb-1 ${LABEL}`}>Where to exclude it</legend>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="radio" name="scope" value="adGroup" defaultChecked className="size-4 accent-[#8b85ff]" />
            <span>Only the ad group {intent.adGroupName}</span>
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="radio" name="scope" value="campaign" className="size-4 accent-[#8b85ff]" />
            <span>The whole campaign {intent.campaignName}</span>
          </label>
        </fieldset>
      )}
      {intent.kind === 'replaceKeyword' && (
        <p className={`text-sm ${TONE.waiting}`}>Google cannot change a keyword in place. It removes this one and adds the new one, so its history and quality score start again.</p>
      )}
    </>
  )
}

/** A quiet button that opens the edit dialog. Renders nothing outside an EditProvider. */
export function EditButton({ intent, children }: { intent: EditIntent; children: React.ReactNode }) {
  const open = useContext(EditContext)
  if (!open) return null
  return (
    <button
      type="button"
      onClick={() => open(intent)}
      className={`inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded-lg px-2 text-sm text-[#8b85ff] underline-offset-4 hover:underline ${FOCUS}`}
    >
      {children}
    </button>
  )
}
