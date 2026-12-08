import { Resend } from 'resend'
import { prisma } from '@/lib/db/prisma'
import type { Enquiry } from '@/lib/validators/enquiry'

const FROM = 'Alexander Grant <alex@alexandergrant.app>'

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** The notice Alex gets. Addressed to `ownerEmail` only, with the visitor as the reply-to, so a reply goes straight to them. */
export function buildEnquiryNotice(enquiry: Enquiry, ownerEmail: string) {
  const who = enquiry.name ?? enquiry.email
  const facts = [
    ['Name', enquiry.name ?? '(not given)'],
    ['Email', enquiry.email],
    ['Asked from', enquiry.source],
  ]
  return {
    from: FROM,
    to: ownerEmail,
    replyTo: enquiry.email,
    subject: `Question from ${who}`,
    text: [
      `${who} asked a question on alexandergrant.app.`,
      '',
      enquiry.question,
      '',
      ...facts.map(([label, value]) => `${label}: ${value}`),
      '',
      'Reply to this email to write back. It is saved in Leads too.',
    ].join('\n'),
    html: [
      `<p>${esc(who)} asked a question on alexandergrant.app.</p>`,
      `<blockquote style="margin:16px 0;padding:0 0 0 14px;border-left:3px solid #ccc;white-space:pre-wrap">${esc(enquiry.question)}</blockquote>`,
      `<p>${facts.map(([label, value]) => `${label}: ${esc(value)}`).join('<br>')}</p>`,
      '<p>Reply to this email to write back. It is saved in Leads too.</p>',
    ].join('\n'),
  }
}

/** True once Resend has accepted the notice. Never throws. */
async function sendEnquiryNotice(enquiry: Enquiry): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  const owner = process.env.BOOKING_NOTIFY_EMAIL
  if (!apiKey || !owner) {
    console.warn('[enquiry] notice not sent: RESEND_API_KEY or BOOKING_NOTIFY_EMAIL is missing')
    return false
  }
  try {
    const { error } = await new Resend(apiKey).emails.send(buildEnquiryNotice(enquiry, owner))
    if (error) console.warn('[enquiry] notice failed', error.message)
    return !error
  } catch (err) {
    console.warn('[enquiry] notice failed', err)
    return false
  }
}

/**
 * Puts the visitor's address on the row the limit check logged, then tells Alex. The row starts
 * as 'failed' and turns 'sent' only once the notice is accepted, so a notice that never went out
 * cannot read as sent. Throws only if the address could not be saved, which is the one case
 * where the visitor has to be told it did not go through.
 */
export async function deliverEnquiry(id: string, enquiry: Enquiry): Promise<void> {
  await prisma.publicRequest.update({ where: { id }, data: { email: enquiry.email, name: enquiry.name ?? null, status: 'failed' } })
  if (!(await sendEnquiryNotice(enquiry))) return
  try {
    await prisma.publicRequest.update({ where: { id }, data: { status: 'sent' } })
  } catch (err) {
    console.error('[enquiry] status not saved', err)
  }
}
