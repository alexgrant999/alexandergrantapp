'use client'
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { trackEvent } from '@/lib/track'

// The path calendar_seen was last sent on. Going to the details and back remounts the picker, and must not count twice.
let seenOn: string | null = null

/**
 * Counts the picker being looked at, and the day or time tapped. The links stay server rendered
 * and name themselves with data-pick, so this one listener is all the script they need.
 * Seen means a full second in the middle half of the screen, not a scroll past.
 */
export function PickerTracking({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    const path = window.location.pathname
    if (!el || seenOn === path || !('IntersectionObserver' in window)) return
    let timer: number | undefined
    const observer = new IntersectionObserver(
      entries => {
        window.clearTimeout(timer)
        if (!entries.at(-1)?.isIntersecting) return
        timer = window.setTimeout(() => {
          seenOn = path
          observer.disconnect()
          trackEvent('calendar_seen')
        }, 1000)
      },
      { rootMargin: '-25% 0px' },
    )
    observer.observe(el)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [])

  const onClick = (e: MouseEvent) => {
    const pick = (e.target as Element).closest<HTMLElement>('a[data-pick]')?.dataset.pick
    if (pick === 'day') trackEvent('day_picked')
    if (pick === 'soonest' || pick === 'calendar') trackEvent('time_picked', { from: pick })
  }

  return <div ref={ref} onClick={onClick}>{children}</div>
}
