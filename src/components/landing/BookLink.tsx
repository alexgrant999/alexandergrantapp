'use client'
import type { ReactNode } from 'react'
import { trackEvent } from '@/lib/track'

/** A link down to the booking section that counts the tap. */
export function BookLink({ place, className, children }: { place: 'header' | 'hero'; className: string; children: ReactNode }) {
  return <a className={className} href="#book" onClick={() => trackEvent('book_tap', { place })}>{children}</a>
}
