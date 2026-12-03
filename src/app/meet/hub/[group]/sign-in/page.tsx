import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { HubShell } from '@/components/meetup/HubShell'
import { SignInForm } from '@/components/meetup/SignInForm'
import { currentMember } from '@/lib/services/meetup-auth'
import { getGroup } from '@/lib/services/meetup-hub'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ group: string }> }

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
}

/**
 * Asks for an email and always answers the same way, so the page never says who is a member.
 * Someone already signed in goes straight to the hub.
 */
export default async function SignInPage({ params }: Props) {
  const group = await getGroup((await params).group)
  if (!group) notFound()
  if (await currentMember(group.id)) redirect(`/meet/hub/${group.slug}`)

  return (
    <HubShell group={group} member={null} current="sign-in">
      <div className="bk-grid">
        <SignInForm group={group.slug} groupName={group.name} idPrefix="s" variant="page" hint="The one you used to save your seat.">
          <p className="bk-copy mh-after">New here? Alex adds people after they come to a session. You’ll get an email when you’re in.</p>
        </SignInForm>
      </div>
    </HubShell>
  )
}
