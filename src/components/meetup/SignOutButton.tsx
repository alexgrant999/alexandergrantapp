'use client'
import { useTransition } from 'react'
import { signOutAction } from '@/app/meet/hub/[group]/actions'

/** Signs out, then reloads, so the page comes back as a visitor sees it with a full page load. */
export function SignOutButton({ group }: { group: string }) {
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      className="bk-linkbutton"
      disabled={pending}
      onClick={() => start(async () => {
        await signOutAction(group)
        window.location.reload()
      })}
    >
      {pending ? 'Signing out…' : 'Sign out'}
    </button>
  )
}
