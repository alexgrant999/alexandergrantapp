'use client'
import type { ReactNode } from 'react'
import { sendGAEvent } from '@next/third-parties/google'

const WHATSAPP = `https://wa.me/12122038499?text=${encodeURIComponent('Hi Alex, I’d like to talk about my business.')}`

// Opening WhatsApp is intent, not a lead: the visitor can close it without sending. No generate_lead and no Ads conversion here.
export function WhatsAppLink({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={WHATSAPP}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => sendGAEvent('event', 'whatsapp_open')}
    >
      {children}<span className="sr-only"> (opens WhatsApp in a new tab)</span>
    </a>
  )
}
