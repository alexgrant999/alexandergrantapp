'use client'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { sendGAEvent } from '@next/third-parties/google'

const FALLBACK = 'That did not go through. Try again, or email me at alexandergrantapp@gmail.com.'
const MAX_CHARS = 1000

// Colour and type come from the page it sits on (currentColor, inherited fonts), so it looks at home in any of the dark page kits.
// No <p> or heading inside: the page kits style those by element and would reach in.
const LABEL = 'mt-5 block text-[1.0625rem] leading-[1.4] opacity-80'
const FIELD =
  'm-0 block min-h-12 w-full rounded-none border-0 border-b border-solid border-current/60 bg-transparent px-0 pt-2.5 pb-3 text-[1.125rem] leading-normal text-inherit ' +
  'placeholder:text-current placeholder:opacity-60 focus-visible:border-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current ' +
  'aria-invalid:border-b-[3px] aria-invalid:border-double aria-invalid:border-current'

/**
 * "Ask Alex by email": an address and a question, posted to /api/enquiry. On success the form
 * gives way to a plain note, and focus moves to it. The page supplies any visible heading.
 */
export function EnquiryForm({ source, className }: { source: string; className?: string }) {
  const id = useId()
  const [email, setEmail] = useState('')
  const [question, setQuestion] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [wrong, setWrong] = useState<'email' | 'question' | null>(null)
  const [sentTo, setSentTo] = useState('')
  const emailRef = useRef<HTMLInputElement>(null)
  const questionRef = useRef<HTMLTextAreaElement>(null)
  const trapRef = useRef<HTMLInputElement>(null)
  const sentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (sentTo) sentRef.current?.focus()
  }, [sentTo])

  function refuse(field: 'email' | 'question', message: string) {
    setError(message)
    setWrong(field)
    ;(field === 'email' ? emailRef : questionRef).current?.focus()
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const address = email.trim()
    const asked = question.trim()
    if (!address.includes('@')) return refuse('email', address ? 'That email doesn’t look right yet. Check it and try again.' : 'Type your email so I can reply.')
    if (!asked) return refuse('question', 'Type your question so I know what to answer.')
    setBusy(true)
    setError('')
    setWrong(null)
    try {
      const res = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, question: asked, name: name.trim() || undefined, source, company: trapRef.current?.value ?? '' }),
      })
      if (res.ok) {
        sendGAEvent('event', 'generate_lead', { method: 'enquiry' })
        setSentTo(address)
        return
      }
      const body: unknown = await res.json().catch(() => null)
      setError(body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' && body.error.trim() ? body.error : FALLBACK)
    } catch {
      setError(FALLBACK)
    } finally {
      setBusy(false)
    }
  }

  const statusId = `${id}-status`
  return (
    <div className={className}>
      <div aria-live="polite">
        {sentTo && (
          <div ref={sentRef} tabIndex={-1} className="font-bold [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current">
            Thanks. I’ll reply to {sentTo}.
          </div>
        )}
      </div>
      {!sentTo && (
        <form onSubmit={submit} noValidate aria-label="Ask Alex by email">
          <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
            <label htmlFor={`${id}-website`}>Website</label>
            <input ref={trapRef} id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
          </div>
          <label htmlFor={`${id}-email`} className={`${LABEL} first-of-type:mt-0`}>Your email</label>
          <input ref={emailRef} id={`${id}-email`} className={FIELD} name="email" type="email" inputMode="email" autoComplete="email" maxLength={254} required
            value={email} onChange={e => setEmail(e.target.value)} aria-invalid={wrong === 'email' || undefined} aria-describedby={wrong === 'email' ? statusId : undefined} />
          <label htmlFor={`${id}-question`} className={LABEL}>Your question</label>
          <textarea ref={questionRef} id={`${id}-question`} className={`${FIELD} resize-y`} name="question" rows={4} maxLength={MAX_CHARS} required
            placeholder="What do you sell, and where does it feel stuck?"
            value={question} onChange={e => setQuestion(e.target.value)} aria-invalid={wrong === 'question' || undefined} aria-describedby={wrong === 'question' ? statusId : undefined} />
          <label htmlFor={`${id}-name`} className={LABEL}>Your name (optional)</label>
          <input id={`${id}-name`} className={FIELD} name="name" type="text" autoComplete="name" maxLength={80}
            value={name} onChange={e => setName(e.target.value)} />
          <button type="submit" aria-disabled={busy || undefined}
            className="mt-6 inline-flex min-h-[52px] cursor-pointer items-center rounded-[2px] border border-solid border-current/70 bg-transparent px-6 text-[1.0625rem] leading-none font-bold text-inherit hover:border-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current aria-disabled:cursor-default aria-disabled:opacity-70">
            {busy ? 'Sending…' : 'Send my question'}
          </button>
          <div className="mt-3 text-[1.0625rem] leading-normal opacity-80">I read these myself and reply by email.</div>
          <div id={statusId} role="status" aria-live="polite" className="mt-3 font-bold">{error}</div>
        </form>
      )}
    </div>
  )
}
