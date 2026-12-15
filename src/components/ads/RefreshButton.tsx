'use client'
import { useActionState } from 'react'
import { refreshAdsAction, type RefreshResult } from '@/app/dashboard/ads/actions'

/** Asks for fresh figures. The action revalidates the ads pages, so the numbers and the "read at" time redraw on their own. */
export function RefreshButton({ label = 'Refresh' }: { label?: string }) {
  const [result, action, pending] = useActionState<RefreshResult | null, FormData>(refreshAdsAction, null)

  return (
    <form
      action={action}
      onSubmit={event => {
        if (pending) event.preventDefault()
      }}
      className="inline-flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      <button
        type="submit"
        aria-disabled={pending}
        className="inline-flex min-h-11 items-center rounded-lg bg-[#1e1e2e] px-4 text-sm font-semibold text-[#e8e8f0] transition-colors cursor-pointer hover:bg-[#252535] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff] aria-disabled:cursor-progress aria-disabled:opacity-60"
      >
        {pending ? 'Reading Google Ads…' : label}
      </button>
      <span className="text-sm text-[#e07a7a]" aria-live="polite">{result && !result.ok ? result.error : ''}</span>
    </form>
  )
}
