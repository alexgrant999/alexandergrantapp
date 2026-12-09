'use client'
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { sendGAEvent } from '@next/third-parties/google'
import type { SiteReport } from '@/lib/validators/site-report'
import { errorFrom } from './errors'

const FALLBACK = 'That did not go through. Try again, or email me at alexandergrantapp@gmail.com.'

/**
 * Emails the visitor the report they are looking at. On success the form gives way to a plain note, and focus moves to it.
 * A visitor who already asked during the wait (sentTo) gets the note straight away, without the focus move.
 */
export function LeadForm({
  report,
  token,
  reportRef,
  initialEmail,
  sentTo: sentBefore,
  onSent,
  emailRef: emailRefProp,
}: {
  report: SiteReport
  token: string
  /** The id of the saved run, so the email is matched to this exact report. */
  reportRef?: string
  initialEmail?: string
  sentTo?: string
  onSent?: (address: string) => void
  emailRef?: RefObject<HTMLInputElement | null>
}) {
  const [email, setEmail] = useState(initialEmail ?? '')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [emailWrong, setEmailWrong] = useState(false)
  const [sentNow, setSentNow] = useState('')
  const ownEmailRef = useRef<HTMLInputElement>(null)
  const emailRef = emailRefProp ?? ownEmailRef
  const trapRef = useRef<HTMLInputElement>(null)
  const sentRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (sentNow) sentRef.current?.focus()
  }, [sentNow])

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
      const res = await fetch('/api/site-report/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, name: name.trim() || undefined, report, token, ref: reportRef || undefined, company: trapRef.current?.value ?? '' }),
      })
      if (res.ok) {
        sendGAEvent('event', 'generate_lead', { method: 'site_report' })
        setSentNow(address)
        onSent?.(address)
        return
      }
      const body: unknown = await res.json().catch(() => null)
      setError(errorFrom(body, FALLBACK))
      if (res.status === 400) setEmailWrong(true)
    } catch {
      setError(FALLBACK)
    } finally {
      setBusy(false)
    }
  }

  const sentTo = sentNow || sentBefore
  return (
    <section className="rp-lead" aria-labelledby="rp-lead-h">
      <h3 id="rp-lead-h" className="rp-lead-h">Or have me send the full report</h3>
      <div aria-live="polite">
        {sentTo && (
          <p ref={sentRef} tabIndex={-1} className="rp-sent">
            Sent. Your report is on its way to {sentTo}.
          </p>
        )}
      </div>
      {!sentTo && (
        <>
          <p className="rp-lead-hint">Leave your email and it will be in your inbox in a minute. I see who asked, and no one else does.</p>
          <form className="rp-lead-form" onSubmit={submit} noValidate>
            <div className="rp-trap" aria-hidden="true">
              <label htmlFor="rp-website">Website</label>
              <input ref={trapRef} id="rp-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
            </div>
            <label htmlFor="rp-email">Your email</label>
            <input ref={emailRef} id="rp-email" className="rp-lead-input" name="email" type="email" inputMode="email" autoComplete="email" maxLength={200} required
              value={email} onChange={e => setEmail(e.target.value)} aria-invalid={emailWrong || undefined} aria-describedby={emailWrong ? 'rp-lead-status' : undefined} />
            <label htmlFor="rp-name">Your name (optional)</label>
            <input id="rp-name" className="rp-lead-input" name="name" type="text" autoComplete="name" maxLength={80}
              value={name} onChange={e => setName(e.target.value)} />
            <button type="submit" className="rp-send" aria-disabled={busy || undefined}>{busy ? 'Sending…' : 'Send me the full report'}</button>
            <p id="rp-lead-status" className="rp-lead-status" role="status" aria-live="polite">{error}</p>
          </form>
        </>
      )}
    </section>
  )
}
