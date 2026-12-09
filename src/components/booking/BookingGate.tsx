'use client'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useTransition } from 'react'
import { isIanaZone } from './format'

/**
 * Stands in for the day and time picker on a page that holds the booking flow lower down,
 * so that page renders without a calendar lookup. When the visitor gets near this section
 * (or presses the button) it puts their time zone in the URL as ?tz=, once, and the server
 * then renders the picker in its place. The plain link works with no script at all.
 */
export function BookingGate({ fallbackZone, bookHref, level }: { fallbackZone: string; bookHref: string; level: 2 | 3 }) {
  const router = useRouter()
  const ref = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  const [pending, startTransition] = useTransition()

  const load = useCallback(() => {
    if (started.current) return
    started.current = true
    let zone = ''
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''
    } catch {
      zone = ''
    }
    const url = new URL(window.location.href)
    url.searchParams.set('tz', zone && isIanaZone(zone) ? zone : fallbackZone)
    startTransition(() => router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false }))
  }, [fallbackZone, router])

  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) load()
      },
      { rootMargin: '600px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [load])

  const Tag = level === 3 ? 'h3' : 'h2'
  return (
    <div ref={ref}>
      <Tag className="bk-h2">Pick a day and time</Tag>
      <p className="bk-copy" role="status">{pending ? 'Finding open times…' : 'Open times show here, on your own clock.'}</p>
      <div className="bk-actions">
        <button type="button" className="bk-button" disabled={pending} onClick={load}>{pending ? 'Finding open times…' : 'Show open times'}</button>
        <a className="bk-textlink" href={bookHref}>Open the booking page</a>
      </div>
    </div>
  )
}
