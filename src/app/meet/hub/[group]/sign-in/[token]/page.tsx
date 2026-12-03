import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { HubShell } from '@/components/meetup/HubShell'
import { SignInForm } from '@/components/meetup/SignInForm'
import { peekSignInToken } from '@/lib/services/meetup-auth'
import { getGroup } from '@/lib/services/meetup-hub'
import { signInTokenSchema } from '@/lib/validators/meetup-hub'
import { ConfirmSignIn } from './ConfirmSignIn'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ group: string; token: string }> }

// The no-referrer policy that keeps the token out of every request comes from ../../layout.tsx.
export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
}

/**
 * The page an emailed sign in link opens. Opening it changes nothing, because mail scanners open
 * links before people do. It checks the link is still good and waits for a tap on the button.
 */
export default async function SignInLinkPage({ params }: Props) {
  const { group: groupSlug, token } = await params
  const group = await getGroup(groupSlug)
  if (!group) notFound()
  const live = signInTokenSchema.safeParse(token).success ? await peekSignInToken(group.slug, token) : null

  return (
    <HubShell group={group} member={null}>
      <div className="bk-grid">
        {live ? (
          <>
            <div className="bk-intro">
              <h1 className="bk-h1 bk-h1-quiet">Sign in to {group.name}</h1>
              <p className="bk-lead">One tap and you’re in. You stay signed in on this device for 30 days.</p>
            </div>
            <div className="bk-step">
              <ConfirmSignIn group={group.slug} token={token} name={live.name} />
            </div>
          </>
        ) : (
          <>
            <div className="bk-intro">
              <h1 className="bk-h1 bk-h1-quiet">That link has run out</h1>
              <p className="bk-lead">Sign-in links work once and last 30 minutes. This one has been used, or it’s older than that.</p>
            </div>
            <div className="bk-step">
              <SignInForm group={group.slug} groupName={group.name} idPrefix="x" hint="The one you used to save your seat." button="Send me a new one" />
            </div>
          </>
        )}
      </div>
    </HubShell>
  )
}
