import { Resend } from 'resend'

/**
 * The meetup hub's emails. Phase 1 has two: the sign in link and "You've been added".
 * Builders are pure and escape every piece of text that came from a person. Senders are
 * best effort and never throw, the same as booking-email.ts: they run after the response,
 * where nobody could act on a failure. Never log a token or an address.
 */

const FROM_ADDRESS = 'alex@alexandergrant.app'
const REPLY_TO = 'alexandergrantapp@gmail.com'

const INK = '#152019'
const MUTED = '#4e594f'
const GREEN = '#134e34'

export type BuiltEmail = { subject: string; text: string; html: string }

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)
}

/** Header safe: no line breaks, and nothing that could close the display name. */
export function headerText(s: string): string {
  return s.replace(/[\r\n"<>\\]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
}

function layout(groupName: string, paragraphs: string[], button: { label: string; url: string }, after: string[]): string {
  const p = (html: string, color = INK) => `<p style="color: ${color}; font-size: 16px; line-height: 1.5; margin: 0 0 16px;">${html}</p>`
  return [
    `<div style="background: #f3f0e8; padding: 24px 12px;">`,
    `<div style="font-family: Georgia, 'Times New Roman', serif; max-width: 560px; margin: 0 auto; padding: 28px 24px; background: #ffffff;">`,
    `<p style="font-family: Helvetica, Arial, sans-serif; font-size: 13px; letter-spacing: 0.04em; text-transform: uppercase; color: ${MUTED}; margin: 0 0 20px;">${escapeHtml(groupName)}</p>`,
    ...paragraphs.map(html => p(html)),
    `<p style="margin: 24px 0;"><a href="${escapeHtml(button.url)}" style="display: inline-block; background: ${GREEN}; color: #ffffff; padding: 12px 20px; font-family: Helvetica, Arial, sans-serif; font-weight: 600; text-decoration: none;">${escapeHtml(button.label)}</a></p>`,
    ...after.map(html => p(html, MUTED)),
    `</div></div>`,
  ].join('')
}

/** Greets by name only once the member has signed in, so text a stranger typed into a poll is never sent back as a greeting. */
export function buildSignInEmail(input: { name: string | null; groupName: string; url: string }): BuiltEmail {
  const greeting = input.name ? `Hi ${input.name.trim().split(/\s+/)[0]},` : 'Hi,'
  const lead = `Here's your link to sign in to ${input.groupName}. It works once, for the next 30 minutes.`
  const ignore = "Didn't ask for this? You can ignore it. Nobody can sign in without this email."
  return {
    subject: headerText(`Your sign-in link for ${input.groupName}`),
    text: [greeting, lead, `Sign in: ${input.url}`, ignore].join('\n\n'),
    html: layout(
      input.groupName,
      [escapeHtml(greeting), escapeHtml(lead)],
      { label: 'Sign in', url: input.url },
      [
        `If the button doesn't work, copy this into your browser:<br /><span style="word-break: break-all;">${escapeHtml(input.url)}</span>`,
        escapeHtml(ignore),
      ],
    ),
  }
}

/** No name and no token: approval can come hours before it is read, so the button opens the sign in page. */
export function buildAddedEmail(input: { groupName: string; url: string }): BuiltEmail {
  const lead = `You're in. Alex has added you to ${input.groupName}, the group from the online meetup.`
  const how = "Sign in with this email to read the session recaps. There's no password: you ask for a link and it comes here."
  const once = 'You get this once, because Alex added you.'
  return {
    subject: headerText(`You're in: ${input.groupName}`),
    text: [lead, how, `Sign in: ${input.url}`, once].join('\n\n'),
    html: layout(input.groupName, [escapeHtml(lead), escapeHtml(how)], { label: 'Sign in', url: input.url }, [escapeHtml(once)]),
  }
}

/** Resolves to Resend's id, or null when it was not sent. */
async function send(to: string, fromName: string, email: BuiltEmail, label: string): Promise<string | null> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.warn(`[meetup-email] RESEND_API_KEY not set, ${label} not sent`)
    return null
  }
  try {
    const { data, error } = await new Resend(apiKey).emails.send({
      from: `"${headerText(fromName)}" <${FROM_ADDRESS}>`,
      to,
      replyTo: REPLY_TO,
      subject: email.subject,
      html: email.html,
      text: email.text,
    })
    if (error) console.warn(`[meetup-email] ${label} failed`, error.message)
    return data?.id ?? null
  } catch (err) {
    console.warn(`[meetup-email] ${label} failed`, err instanceof Error ? err.message : 'unknown error')
    return null
  }
}

export async function sendSignInEmail(
  to: string,
  input: { memberId: string; name: string | null; groupName: string; url: string },
): Promise<string | null> {
  return send(to, input.groupName, buildSignInEmail(input), `sign in link for member ${input.memberId}`)
}

export async function sendAddedEmail(to: string, input: { memberId: string; groupName: string; url: string }): Promise<string | null> {
  return send(to, input.groupName, buildAddedEmail(input), `added email for member ${input.memberId}`)
}
