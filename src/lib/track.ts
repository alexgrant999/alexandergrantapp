import { sendGAEvent } from '@next/third-parties/google'

// Inlined at build. Both must be set for the Google Ads lead conversion to fire.
const ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID
const LEAD_LABEL = process.env.NEXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL

export type SiteEvent = 'book_tap' | 'calendar_seen' | 'day_picked' | 'time_picked' | 'details_seen' | 'booking_error' | 'video_sound' | 'first_job_ask' | 'first_job_reply' | 'job_tap'
export type LeadMethod = 'enquiry' | 'site_report' | 'site_report_wait' | 'first_job'

/** One step a visitor took. Never pass anything they typed. */
export function trackEvent(name: SiteEvent, params: Record<string, string> = {}): void {
  sendGAEvent('event', name, params)
}

/** A visitor left their email. Callers skip it when the honeypot is filled, since the server accepts those and saves nothing. Goes to GA4 as generate_lead and to Google Ads as the lead conversion. */
export function trackLead(method: LeadMethod): void {
  sendGAEvent('event', 'generate_lead', { method })
  if (ADS_ID && LEAD_LABEL) sendGAEvent('event', 'conversion', { send_to: `${ADS_ID}/${LEAD_LABEL}` })
}
