'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { sendGAEvent } from '@next/third-parties/google'
import type { SiteReport as Report } from '@/lib/validators/site-report'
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
  | { kind: 'working' }
  | { kind: 'error'; message: string; field: boolean }
  | { kind: 'done'; report: Report; token: string }

function stageAt(seconds: number) {
  return STAGES.reduce((words, [from, w]) => (seconds >= from ? w : words), STAGES[0][1])
}

function isReport(body: unknown): body is Report & { token?: unknown } {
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
  const heroRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const reportRef = useRef<HTMLHeadingElement>(null)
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
    setElapsed(0)
    setPhase({ kind: 'working' })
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
        body: JSON.stringify({ url }),
        signal: controller.signal,
      })
      const body: unknown = await res.json().catch(() => null)
      if (res.ok && isReport(body)) {
        setPhase({ kind: 'done', report: body, token: typeof body.token === 'string' ? body.token : '' })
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

  const fieldError = phase.kind === 'error' && phase.field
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
                  <span aria-hidden="true">{elapsed} {elapsed === 1 ? 'second' : 'seconds'}. </span>Keep this page open.
                </p>
              )}
            </form>
          </div>
          <div className="rp-aside">{aside}</div>
        </div>

        {phase.kind === 'done' && (
          <ReportView report={phase.report} headingRef={reportRef} callMinutes={callMinutes} onAgain={readAnother} />
        )}
      </div>

      {phase.kind === 'done' && (
        <section className="rp-next" aria-labelledby="rp-next-h">
          <div className="rp-wrap rp-next-in">
            <h2 id="rp-next-h" className="rp-next-h">I can fix it for you.</h2>
            <div>
              <p className="rp-next-copy">
                Book a free {callMinutes} minute call. Bring this report and I’ll tell you what I’d fix first, and whether you need me for it.
              </p>
              <Link className="rp-button" href="/book?source=site-report">Book a {callMinutes} minute call</Link>
              <LeadForm report={phase.report} token={phase.token} />
            </div>
          </div>
        </section>
      )}
    </>
  )
}
