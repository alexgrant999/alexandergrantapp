import type { ReactNode } from 'react'
import { BookingStyles } from '@/components/booking/BookingStyles'
import { PollStyles } from '@/app/meet/[slug]/PollStyles'
import { SessionStyles } from '@/app/meet/[slug]/session/SessionStyles'
import { HubStyles } from './HubStyles'
import { SignOutButton } from './SignOutButton'

/**
 * The frame around every hub page and the recap: the wordmark with who is signed in (or a way
 * to sign in), the group's folio row, then the page's own grid, then a footer with no email address.
 * Links are plain anchors so moving between the tagged recap and the untagged hub is a full page load.
 */
export function HubShell({
  group,
  member,
  current,
  fact,
  nextSessionHref,
  hostLink,
  children,
}: {
  group: { slug: string; name: string }
  member: { name: string } | null
  current?: 'hub' | 'resources' | 'sign-in'
  /** A plain fact for the right of the folio: "Members only", "Shared by link". */
  fact?: string
  nextSessionHref?: string | null
  /** Only for the host, signed in to the dashboard: the way back to the page that edits this one. */
  hostLink?: { href: string; label: string } | null
  children: ReactNode
}) {
  const hubHref = `/meet/hub/${group.slug}`
  return (
    <div className="bk">
      <BookingStyles />
      <PollStyles />
      <SessionStyles />
      <HubStyles />
      <header className="bk-page bk-top">
        <a className="bk-mark" href="/">Alexander Grant</a>
        {member ? (
          <div className="mh-account">
            <p><span className="mh-as">Signed in as </span><b>{member.name}</b></p>
            <SignOutButton group={group.slug} />
          </div>
        ) : (
          <a className="bk-textlink mh-top-link" href={`${hubHref}/sign-in`} aria-current={current === 'sign-in' ? 'page' : undefined}>Sign in</a>
        )}
      </header>
      <main id="content" className="bk-page bk-main">
        <nav className="mh-folio" aria-label={group.name}>
          <ul className="mh-tabs">
            <li><a href={hubHref} aria-current={current === 'hub' ? 'page' : undefined}>Recaps</a></li>
            <li><a href={`${hubHref}/resources`} aria-current={current === 'resources' ? 'page' : undefined}>Resources</a></li>
            {nextSessionHref && <li><a href={nextSessionHref}>Next session</a></li>}
            {hostLink && <li><a href={hostLink.href}>{hostLink.label}</a></li>}
          </ul>
          {fact && <p className="mh-fact">{fact}</p>}
        </nav>
        {children}
      </main>
      <footer className="bk-foot">
        <div className="bk-foot-in">
          <p>{group.name} is run by Alex Grant, New York</p>
          <p>Questions? Reply to any email from the hub.</p>
        </div>
      </footer>
    </div>
  )
}
