'use client'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

/**
 * One labelled menu that opens the chosen address. The phone form of a row of links: the current
 * choice is always in view. Keyed on the current address so it shows the new choice while the
 * page is being read, and the real one once it arrives. Colours are written out, as in RefreshButton,
 * because ui.tsx imports this file.
 */
export function JumpSelect({ label, value, options }: { label: string; value: string; options: { label: string; href: string; disabled?: boolean }[] }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-2 text-sm font-medium text-[#e8e8f0]">
        {label}
        <span className="font-normal text-[#c8c8d8]" aria-live="polite">{pending ? 'Opening…' : ''}</span>
      </span>
      <select
        key={value}
        defaultValue={value}
        onChange={event => {
          const href = event.target.value
          startTransition(() => router.push(href))
        }}
        className="min-h-11 w-full cursor-pointer rounded-lg border border-[#6b6b8a] bg-[#13131a] px-3.5 pr-8 text-sm text-[#e8e8f0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff]"
      >
        {options.map(option => <option key={option.href} value={option.href} disabled={option.disabled}>{option.label}</option>)}
      </select>
    </label>
  )
}
