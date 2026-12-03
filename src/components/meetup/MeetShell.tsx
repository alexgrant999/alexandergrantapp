import type { ReactNode } from 'react'
import { BookingShell } from '@/components/booking/BookingShell'
import { sessionPlan } from '@/lib/meetup-sessions'
import { currentMember, currentViewer } from '@/lib/services/meetup-auth'
import { getGroupForPoll, nextGroupSession } from '@/lib/services/meetup-hub'
import { HubShell } from './HubShell'
import { nextSessionHref } from './NextSession'

/**
 * The frame for a session's poll and plan pages: the same menu as the hub and the recap, with this
 * session's own links under it. A poll that belongs to no group falls back to the plain booking frame.
 */
export async function MeetShell({
  poll,
  current,
  fact,
  folio,
  recapHref,
  tz,
  intro,
  aside,
  children,
}: {
  poll: { id: string; slug: string }
  current: 'times' | 'plan'
  /** The plain fact on the right of the menu row: "4 people have answered". */
  fact: string
  /** Names the page in the fallback frame. */
  folio: string
  recapHref: string | null
  tz: string | null
  intro: ReactNode
  aside?: ReactNode
  children: ReactNode
}) {
  const group = await getGroupForPoll(poll.slug)
  if (!group) {
    return <BookingShell folio={folio} step={fact} intro={intro} aside={aside}>{children}</BookingShell>
  }
  const [member, viewer, next] = await Promise.all([currentMember(group.id), currentViewer(group.id), nextGroupSession(group.id)])
  return (
    <HubShell
      group={group}
      member={member}
      fact={fact}
      nextSessionHref={next && next.slug !== poll.slug ? nextSessionHref(next) : null}
      hostLink={viewer.host ? { href: `/dashboard/meetups/${poll.id}`, label: 'Host dashboard' } : null}
      session={{ slug: poll.slug, current, hasPlan: sessionPlan(poll.slug) !== null, recapHref, tz }}
    >
      <div className="bk-grid">
        <div className="bk-intro">{intro}</div>
        <div className="bk-step">{children}</div>
        {aside && <div className="bk-aside">{aside}</div>}
      </div>
    </HubShell>
  )
}
