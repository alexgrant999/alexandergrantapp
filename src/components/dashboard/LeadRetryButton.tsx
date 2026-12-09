'use client'
import { useState, useTransition } from 'react'
import { retryLeadEmailAction } from '@/app/dashboard/leads/actions'

/** Sends a failed report email again. The action revalidates the page, so the status redraws on its own. */
export function LeadRetryButton({ leadId }: { leadId: string }) {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState('')

  const retry = () => {
    setMessage('')
    startTransition(async () => {
      const result = await retryLeadEmailAction(leadId)
      setMessage(result.ok ? 'Sent.' : result.error ?? 'The email did not go out. Try again in a minute.')
    })
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <button
        type="button"
        onClick={retry}
        disabled={pending}
        className="inline-flex min-h-11 items-center rounded-lg bg-[#1e1e2e] px-4 text-sm font-semibold text-[#e8e8f0] transition-colors cursor-pointer hover:bg-[#252535] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff] disabled:cursor-progress disabled:opacity-60"
      >
        {pending ? 'Sending…' : 'Retry'}
      </button>
      <span className="text-sm text-[#c8c8d8]" aria-live="polite">{message}</span>
    </span>
  )
}
