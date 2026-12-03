'use client'
import { useRef, useState, useTransition, type FormEvent } from 'react'
import { redeemSignInAction } from '../actions'

/**
 * The one button on the emailed link's page. Pressing it uses the link up and sets the cookie,
 * then a full page load replaces this address, so the token leaves the address bar and history.
 */
export function ConfirmSignIn({ group, token, name }: { group: string; token: string; name: string | null }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<'expired' | 'failed' | null>(null)
  const statusRef = useRef<HTMLDivElement>(null)

  function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    start(async () => {
      const result = await redeemSignInAction(group, token)
      if (result.ok) {
        window.location.replace(`/meet/hub/${group}`)
        return
      }
      setError(result.error === 'expired' ? 'expired' : 'failed')
      statusRef.current?.focus()
    })
  }

  return (
    <form className="bk-form" onSubmit={signIn}>
      <div ref={statusRef} className="bk-status" role="status" aria-live="polite" tabIndex={-1}>
        {error === 'expired' && <>That link has run out. <a className="bk-textlink" href={`/meet/hub/${group}/sign-in`}>Ask for a new one</a></>}
        {error === 'failed' && 'That didn’t work. Please press the button again.'}
      </div>
      {error !== 'expired' && (
        <div className="bk-submit">
          <button className="bk-button" type="submit" disabled={pending}>
            {pending ? 'Signing in…' : name ? `Sign in as ${name}` : 'Sign in'}
          </button>
          <p className="bk-hint">The link only works once, so it waits for your tap.</p>
        </div>
      )}
    </form>
  )
}
