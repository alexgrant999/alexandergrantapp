'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { sendGAEvent } from '@next/third-parties/google'
import { trackLead } from '@/lib/track'
import { reportSlug, type SiteReport as Report } from '@/lib/validators/site-report'
import { WhatsAppLink } from '@/components/booking/ContactLinks'
import { errorFrom } from './errors'
import { LeadForm } from './LeadForm'
import { ReportView } from './ReportView'

// The server allows four minutes. A little longer here, so its own error sentence arrives before this one.
const TIMEOUT_MS = 250_000
const FALLBACK = 'That did not go through. Check the address and your connection, then try again.'
const TIMED_OUT = 'That took a few minutes, so I stopped waiting. Try again in a moment.'
export const HANDOFF_KEY = 'site-report-address'
const EMPTY = 'Type your website’s address first.'
const NOT_AN_ADDRESS = 'That doesn’t look like a web address yet. Try something like yourshop.com.'
const WAIT_FALLBACK = 'That did not go through. Try again, or keep this page open and the report will show here.'

// What the visitor reads while they wait: timed guesses at where the work usually is, never a percentage.
const STAGES: [fromSecond: number, words: string][] = [
  [0, 'Reading the page.'],
  [6, 'Opening it on a phone and timing it.'],
  [22, 'Checking what it tells Google.'],
  [36, 'Looking for the way to book or buy.'],
  [50, 'Writing it up.'],
  [80, 'Still writing. A close read takes a minute or two.'],
]

type Phase =
  | { kind: 'idle' }
  | { kind: 'working'; clientRef: string }
  | { kind: 'error'; message: string; field: boolean }
  | { kind: 'done'; report: Report; token: string; ref: string; clientRef: string }

function stageAt(seconds: number) {
  return STAGES.reduce((words, [from, w]) => (seconds >= from ? w : words), STAGES[0][1])
}

function isReport(body: unknown): body is Report & { token?: unknown; ref?: unknown } {
  if (!body || typeof body !== 'object') return false
  const b = body as Record<string, unknown>
  return ['url', 'host', 'fetchedAt', 'summary', 'firstFix'].every(k => typeof b[k] === 'string') && Array.isArray(b.findings) && Array.isArray(b.working)
}

/**
 * The address form, the wait, the report and the next step. One request at a time: the button stays
 * focusable while it works (aria-disabled, not disabled) so a keyboard user keeps their place.
 */
export function SiteReport({ intro, aside, callMinutes }: { intro: ReactNode; aside: ReactNode; callMinutes: number }) {
  const [address, setAddress] = useState('')
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [elapsed, setElapsed] = useState(0)
  const [waitEmail, setWaitEmail] = useState('')
  // Which run the visitor has already asked to have emailed, during the wait or after it.
  const [emailed, setEmailed] = useState<{ clientRef: string; address: string } | null>(null)
  const heroRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const reportRef = useRef<HTMLHeadingElement>(null)
  const leadEmailRef = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const working = phase.kind === 'working'

  useEffect(() => () => abort.current?.abort(), [])

  useEffect(() => {
    if (!working) return
    const started = Date.now()
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => window.clearInterval(id)
  }, [working])

  // The report lands below the form. Bring its first line to the top and put focus on it.
  useEffect(() => {
    if (phase.kind !== 'done') return
    reportRef.current?.scrollIntoView({ block: 'start' })
    reportRef.current?.focus({ preventScroll: true })
  }, [phase])

  // An address typed into the homepage ask box is handed over here, so the visitor does not type it twice.
  useEffect(() => {
    const handed = window.sessionStorage.getItem(HANDOFF_KEY)
    if (!handed) return
    window.sessionStorage.removeItem(HANDOFF_KEY)
    setAddress(handed)
    void run(handed)
  }, [])

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (working) return
    void run(address.trim())
  }

  async function run(url: string) {
    if (!url.includes('.')) {
      setPhase({ kind: 'error', message: url ? NOT_AN_ADDRESS : EMPTY, field: true })
      inputRef.current?.focus()
      return
    }

    sendGAEvent('event', 'site_report_run')
    const clientRef = crypto.randomUUID()
    setElapsed(0)
    setPhase({ kind: 'working', clientRef })
    const controller = new AbortController()
    abort.current = controller
    let timedOut = false
    const timer = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, TIMEOUT_MS)

    try {
      const res = await fetch('/api/site-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, clientRef }),
        signal: controller.signal,
      })
      const body: unknown = await res.json().catch(() => null)
      if (res.ok && isReport(body)) {
        sendGAEvent('event', 'site_report_complete')
        setPhase({
          kind: 'done',
          report: body,
          token: typeof body.token === 'string' ? body.token : '',
          ref: typeof body.ref === 'string' ? body.ref : '',
          clientRef,
        })
      } else {
        setPhase({ kind: 'error', message: errorFrom(body, FALLBACK), field: res.status === 400 })
        if (res.status === 400) inputRef.current?.focus()
      }
    } catch {
      if (controller.signal.aborted && !timedOut) return
      setPhase({ kind: 'error', message: timedOut ? TIMED_OUT : FALLBACK, field: false })
    } finally {
      window.clearTimeout(timer)
    }
  }

  function readAnother() {
    heroRef.current?.scrollIntoView({ block: 'start' })
    inputRef.current?.focus({ preventScroll: true })
    inputRef.current?.select()
  }

  function emailCopy() {
    leadEmailRef.current?.scrollIntoView({ block: 'center' })
    leadEmailRef.current?.focus({ preventScroll: true })
  }

  const fieldError = phase.kind === 'error' && phase.field
  const runRef = phase.kind === 'working' || phase.kind === 'done' ? phase.clientRef : ''
  const emailedTo = emailed && emailed.clientRef === runRef ? emailed.address : ''
  const bookHref = phase.kind === 'done' && phase.ref ? `/book?source=site-report&report=${encodeURIComponent(phase.ref)}` : '/book?source=site-report'
  const statusClass = { idle: '', working: 'is-wait', error: 'is-error', done: 'is-done' }[phase.kind]
  const stage = stageAt(elapsed)

  return (
    <>
      <div className="rp-wrap rp-page">
        <div className={phase.kind === 'done' ? 'rp-hero is-done' : 'rp-hero'} ref={heroRef}>
          <div>
            {intro}
            <form className="rp-form" onSubmit={submit} noValidate>
              <label className="rp-label" htmlFor="rp-url">Your website’s address</label>
              <div className="rp-field">
                <input
                  ref={inputRef}
                  id="rp-url"
                  className="rp-input"
                  name="url"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="yourshop.com"
                  maxLength={300}
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  readOnly={working}
                  aria-invalid={fieldError || undefined}
                  aria-describedby={fieldError ? 'rp-url-note rp-status' : 'rp-url-note'}
                />
                <button type="submit" className="rp-go" aria-disabled={working || undefined}>
                  {working ? 'Reading your website…' : 'Read my website'}
                </button>
              </div>
              <p id="rp-url-note" className="rp-note">
                It reads the one page you give it, in about a minute. I keep the address, the time and a scrambled form of your IP address to stop misuse, as the <Link href="/privacy">privacy</Link> policy explains.
              </p>
              <p id="rp-status" className={`rp-status ${statusClass}`} role="status" aria-live="polite">
                {phase.kind === 'working' && <span key={stage} className="rp-warm">{stage}</span>}
                {phase.kind === 'done' && 'Done. Your report is below.'}
                {phase.kind === 'error' && (
                  <>
                    {phase.message}{' '}
                    {!phase.field && (
                      <span className="rp-offer">Or <Link href="/book?source=site-report">book a {callMinutes} minute call</Link> and I’ll look at it with you.</span>
                    )}
                  </>
                )}
              </p>
              {working && (
                <p className="rp-wait-note">
                  <span aria-hidden="true">{elapsed} {elapsed === 1 ? 'second' : 'seconds'}. </span>
                  {emailedTo ? 'No need to keep this page open.' : 'Keep this page open, or leave your email below and I’ll send it.'}
                </p>
              )}
            </form>
            {phase.kind === 'working' && (
              <WaitForm
                clientRef={phase.clientRef}
                email={waitEmail}
                onEmail={setWaitEmail}
                sentTo={emailedTo}
                onSent={(clientRef, address) => setEmailed({ clientRef, address })}
              />
            )}
          </div>
          <div className="rp-aside">{aside}</div>
        </div>

        {phase.kind === 'done' && (
          <ReportView
            report={phase.report}
            headingRef={reportRef}
            callMinutes={callMinutes}
            onAgain={readAnother}
            onEmailCopy={emailedTo ? undefined : emailCopy}
            permalink={phase.ref ? `/site-report/${reportSlug(phase.ref, phase.report.host)}` : undefined}
          />
        )}
      </div>

      {phase.kind === 'done' && (
        <section className="rp-next" aria-labelledby="rp-next-h">
          <div className="rp-wrap rp-next-in">
            <h2 id="rp-next-h" className="rp-next-h">I can fix it for you.</h2>
            <div>
              <p className="rp-next-copy">
                {phase.ref
                  ? `Book a free ${callMinutes} minute call. I’ll have this report open, and I’ll tell you what I’d fix first, and whether you need me for it.`
                  : `Book a free ${callMinutes} minute call. Bring this report and I’ll tell you what I’d fix first, and whether you need me for it.`}
              </p>
              <div className="rp-actions">
                <Link className="rp-button" href={bookHref}>{phase.ref ? 'Talk this fix through with me' : `Book a ${callMinutes} minute call`}</Link>
                <WhatsAppLink className="rp-quiet">Message me on WhatsApp</WhatsAppLink>
              </div>
              <LeadForm
                report={phase.report}
                token={phase.token}
                reportRef={phase.ref}
                initialEmail={waitEmail}
                sentTo={emailedTo}
                onSent={address => setEmailed({ clientRef: phase.clientRef, address })}
                emailRef={leadEmailRef}
              />
            </div>
          </div>
        </section>
      )}
    </>
  )
}

/**
 * Shown only while the report is being written: leave an email and the server sends the report when it is done,
 * tab open or not. The typed address lives in the parent, so it is still there if the report lands first.
 */
function WaitForm({
  clientRef,
  email,
  onEmail,
  sentTo,
  onSent,
}: {
  clientRef: string
  email: string
  onEmail: (value: string) => void
  sentTo: string
  onSent: (clientRef: string, address: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [emailWrong, setEmailWrong] = useState(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const trapRef = useRef<HTMLInputElement>(null)
  const sentRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (sentTo) sentRef.current?.focus()
  }, [sentTo])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const address = email.trim()
    if (!address.includes('@')) {
      setError(address ? 'That email doesn’t look right yet. Check it and try again.' : 'Type your email so I can send it.')
      setEmailWrong(true)
      emailRef.current?.focus()
      return
    }
    setBusy(true)
    setError('')
    setEmailWrong(false)
    try {
      const res = await fetch('/api/site-report/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientRef, email: address, company: trapRef.current?.value ?? '' }),
      })
      if (res.ok) {
        if (!trapRef.current?.value) trackLead('site_report_wait')
        onSent(clientRef, address)
        return
      }
      const body: unknown = await res.json().catch(() => null)
      setError(errorFrom(body, WAIT_FALLBACK))
      if (res.status === 400) setEmailWrong(true)
    } catch {
      setError(WAIT_FALLBACK)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rp-wait" aria-labelledby="rp-wait-h">
      <h2 id="rp-wait-h" className="rp-lead-h">Rather not wait?</h2>
      <div aria-live="polite">
        {sentTo && (
          <p ref={sentRef} tabIndex={-1} className="rp-sent">
            Got it. I’ll email the report to {sentTo} when it’s ready. You can close this page.
          </p>
        )}
      </div>
      {!sentTo && (
        <>
          <p className="rp-lead-hint">Leave your email and I’ll send it when it’s ready. Then you can close this page.</p>
          <form className="rp-lead-form" onSubmit={submit} noValidate>
            <div className="rp-trap" aria-hidden="true">
              <label htmlFor="rp-wait-website">Website</label>
              <input ref={trapRef} id="rp-wait-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
            </div>
            <label htmlFor="rp-wait-email">Your email</label>
            <input ref={emailRef} id="rp-wait-email" className="rp-lead-input" name="email" type="email" inputMode="email" autoComplete="email" maxLength={200} required
              value={email} onChange={e => onEmail(e.target.value)} aria-invalid={emailWrong || undefined} aria-describedby={emailWrong ? 'rp-wait-status' : undefined} />
            <button type="submit" className="rp-send" aria-disabled={busy || undefined}>{busy ? 'Saving…' : 'Email it to me when it’s ready'}</button>
            <p id="rp-wait-status" className="rp-lead-status" role="status" aria-live="polite">{error}</p>
          </form>
        </>
      )}
    </section>
  )
}
