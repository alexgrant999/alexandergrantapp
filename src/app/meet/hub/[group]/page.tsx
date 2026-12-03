import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { EmptyNote } from '@/components/meetup/EmptyNote'
import { HubShell } from '@/components/meetup/HubShell'
import { NextSession, nextSessionHref } from '@/components/meetup/NextSession'
import { SignInForm } from '@/components/meetup/SignInForm'
import { sessionName } from '@/components/meetup/sessionName'
import { currentMember, currentViewer } from '@/lib/services/meetup-auth'
import { getGroup, getGroupChat, nextGroupSession } from '@/lib/services/meetup-hub'
import { listRecaps } from '@/lib/services/meetup-recap'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ group: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const group = await getGroup((await params).group)
  return { title: group?.name ?? 'Meetup', robots: { index: false, follow: false } }
}

const LEAD = 'For people who run AI agents all day. Each session gets a recap here: the demos and their links, the tools people named, and what we agreed.'

/**
 * The group's home, phase one: who you are signed in as and the recaps you can open.
 * A visitor gets the description, the recaps shared by link, and the sign in form.
 */
export default async function HubPage({ params }: Props) {
  const group = await getGroup((await params).group)
  if (!group) notFound()
  const [member, viewer, next] = await Promise.all([currentMember(group.id), currentViewer(group.id), nextGroupSession(group.id)])
  const recaps = await listRecaps(group.id, viewer)
  const nav = { nextSessionHref: next ? nextSessionHref(next) : null, hostLink: viewer.host ? { href: '/dashboard/meetups', label: 'Host dashboard' } : null }

  if (!member) {
    return (
      <HubShell group={group} member={null} current="hub" {...nav}>
        <div className="bk-grid">
          <div className="bk-intro">
            <h1 className="bk-h1">{group.name}</h1>
            <p className="bk-lead">{group.blurb ?? LEAD}</p>
            <p className="bk-copy">The recaps are for members. Alex adds people after they come to a session.</p>
          </div>
          <div className="bk-step">
            <section aria-labelledby="h-in">
              <h2 id="h-in" className="bk-h2">Sign in to read them</h2>
              <p className="bk-copy">No password. Put in the email you saved your seat with and we’ll send you a link.</p>
              <SignInForm group={group.slug} groupName={group.name} idPrefix="o" />
            </section>
          </div>
          <div className="bk-aside">
            {next && <NextSession next={next} id="h-next" />}
            <section className="mh-aside-block" aria-labelledby="h-shared">
              <h2 id="h-shared" className="bk-h3">Shared recaps</h2>
              {recaps.length > 0 ? (
                <ul className="mh-list">
                  {recaps.map(r => <li key={r.id}><a className="bk-textlink" href={`/meet/${r.slug}/recap`}>{sessionName(r.order).short}</a></li>)}
                </ul>
              ) : (
                <p className="bk-copy">None yet. Recaps stay with members unless everyone on one agrees to share it.</p>
              )}
            </section>
          </div>
        </div>
      </HubShell>
    )
  }

  const chat = await getGroupChat(group.id)

  return (
    <HubShell group={group} member={member} current="hub" fact="Members only" {...nav}>
      <div className="bk-grid">
        <div className="bk-intro">
          <h1 className="bk-h1">{group.name}</h1>
          <p className="bk-lead">{group.blurb ?? LEAD}</p>
        </div>
        <div className="bk-step">
          <section aria-labelledby="h-recaps">
            <h2 id="h-recaps" className="bk-h2">Recaps</h2>
            {recaps.length > 0 ? (
              <ol className="mh-recaps">
                {recaps.map(r => (
                  <li key={r.id}>
                    <a href={`/meet/${r.slug}/recap`}>{sessionName(r.order).short}</a>
                    <span>{r.visibility === 'public' ? 'Shared by link' : 'Members only'}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyNote title="None up yet" body="Each session’s recap goes up here within two days of it: the demos and their links, the tools named, and what we agreed." />
            )}
          </section>
        </div>
        <div className="bk-aside">
          {next && <NextSession next={next} id="h-next" />}
          {chat && (
            <section className="mh-aside-block" aria-labelledby="h-chat">
              <h2 id="h-chat" className="bk-h3">The WhatsApp group</h2>
              <p className="bk-copy">For chat between sessions. Scan this with your phone, or use the link.</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={chat.qr} alt="QR code that joins the WhatsApp group" width={180} height={180} style={{ display: 'block', margin: '14px 0', background: '#fff' }} />
              <p className="bk-copy"><a className="bk-textlink" href={chat.url} target="_blank" rel="noopener noreferrer">Join the group<span className="sr-only"> (opens in a new tab)</span></a></p>
              <p className="bk-copy">Please keep the link to members.</p>
            </section>
          )}
          <section className="mh-aside-block" aria-labelledby="h-you">
            <h2 id="h-you" className="bk-h3">On this device</h2>
            <p className="bk-copy">You stay signed in here for 30 days from when you used the link. Then it asks for your email again.</p>
          </section>
        </div>
      </div>
    </HubShell>
  )
}
