'use client'
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { requestSignInAction, type FormState } from '@/app/meet/hub/[group]/sign-in/actions'

const initial: FormState = { status: 'idle' }
// A courtesy only. The real limits are on the server.
const RESEND_WAIT_SECONDS = 45

/**
 * Email in, link out. After sending it says the same thing whatever the address was, and offers
 * "Send it again" after a short wait. The address stays in this component's memory and is never shown.
 *
 * `page` draws both grid cells (the H1 changes to "Check your email"); `inline` draws only the form.
 * `children` follow the form in the same column.
 */
export function SignInForm({
  group,
  groupName,
  idPrefix,
  variant = 'inline',
  hint,
  button = 'Send me a link',
  children,
}: {
  group: string
  groupName: string
  idPrefix: string
  variant?: 'inline' | 'page'
  hint?: string
  button?: string
  children?: ReactNode
}) {
  const [state, formAction, pending] = useActionState(requestSignInAction, initial)
  const [startedAt] = useState(() => Date.now())
  const [email, setEmail] = useState('')
  // "Use a different email" puts the form back until the next answer arrives.
  const [dismissedAt, setDismissedAt] = useState<number | undefined>()
  const [now, setNow] = useState(() => Date.now())
  const statusRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const sent = state.status === 'saved' && state.at !== dismissedAt
  const left = sent && state.at ? Math.min(RESEND_WAIT_SECONDS, Math.max(0, Math.ceil((state.at + RESEND_WAIT_SECONDS * 1000 - now) / 1000))) : 0

  useEffect(() => {
    if (state.at) statusRef.current?.focus()
  }, [state.at])

  useEffect(() => {
    if (left <= 0) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [left])

  function sendAgain() {
    const data = new FormData()
    data.set('group', group)
    data.set('email', email)
    data.set('website', '')
    data.set('startedAt', String(startedAt))
    startTransition(() => formAction(data))
  }

  function chooseDifferentEmail() {
    setEmail('')
    setDismissedAt(state.at)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const error = state.status === 'error' && !sent ? state.message ?? '' : ''
  const hintId = `${idPrefix}-email-hint`
  const waitId = `${idPrefix}-wait`

  const form = (
    <form action={formAction} className="bk-form">
      <input type="hidden" name="group" value={group} />
      <input type="hidden" name="startedAt" value={startedAt} />
      <div className="bk-trap" aria-hidden="true">
        <label>Website <input name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      <div ref={statusRef} className="bk-status" role="status" aria-live="polite" tabIndex={-1}>{error}</div>
      <div className="bk-field">
        <label className="bk-label" htmlFor={`${idPrefix}-email`}>Email</label>
        {hint && <p className="bk-hint" id={hintId}>{hint}</p>}
        <input
          ref={inputRef}
          id={`${idPrefix}-email`}
          className="bk-input"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={200}
          value={email}
          onChange={e => setEmail(e.target.value)}
          aria-describedby={hint ? hintId : undefined}
          aria-invalid={error ? true : undefined}
        />
      </div>
      <div className="bk-submit">
        <button className="bk-button" type="submit" disabled={pending}>{pending ? 'Sending…' : button}</button>
      </div>
    </form>
  )

  const again = (
    <>
      <div className="bk-actions">
        <button className="bk-button" type="button" onClick={sendAgain} disabled={pending || left > 0} aria-describedby={left > 0 ? waitId : undefined}>
          {pending ? 'Sending…' : 'Send it again'}
        </button>
        <button className="bk-linkbutton" type="button" onClick={chooseDifferentEmail}>Use a different email</button>
      </div>
      {left > 0 && <p className="bk-copy mh-wait" id={waitId}>You can send another in {left} {left === 1 ? 'second' : 'seconds'}.</p>}
    </>
  )

  if (variant === 'inline') {
    return (
      <>
        {sent ? (
          <>
            <div ref={statusRef} className="ms-in" role="status" aria-live="polite" tabIndex={-1}>
              <b>Check your email</b>
              <p>If that address belongs to a member, a sign-in link is on its way. It works once, for 30 minutes.</p>
              <p>It can take a minute. If it isn’t there, check your spam folder.</p>
            </div>
            {again}
          </>
        ) : form}
        {children}
      </>
    )
  }

  return (
    <>
      <div className="bk-intro">
        <h1 className="bk-h1">{sent ? 'Check your email' : 'Sign in'}</h1>
        <p className="bk-lead">
          {sent
            ? 'If that address belongs to a member, a sign-in link is on its way. It works once, for 30 minutes.'
            : `${groupName} has no passwords. Put in the email you used to save your seat and we’ll send you a link.`}
        </p>
      </div>
      <div className="bk-step">
        {sent ? (
          <>
            <div ref={statusRef} className="ms-in" role="status" aria-live="polite" tabIndex={-1}>
              <b>Look for an email from {groupName}.</b>
              <p>It can take a minute. If it isn’t there, check your spam folder.</p>
            </div>
            {again}
          </>
        ) : form}
        {children}
      </div>
    </>
  )
}
