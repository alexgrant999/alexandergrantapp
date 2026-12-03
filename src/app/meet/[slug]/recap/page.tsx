import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Fragment } from 'react'
import { VisitorTimezone } from '@/components/booking/VisitorTimezone'
import { alsoIn, firstParam, formatDayLong, formatTime, isIanaZone } from '@/components/booking/format'
import { MEETUP_ZONES } from '@/components/booking/zones'
import { Breadcrumbs } from '@/components/meetup/Breadcrumbs'
import { EmptyNote } from '@/components/meetup/EmptyNote'
import { HubShell } from '@/components/meetup/HubShell'
import { NextSession, nextSessionHref } from '@/components/meetup/NextSession'
import { RecapStyles } from '@/components/meetup/RecapStyles'
import { SignInForm } from '@/components/meetup/SignInForm'
import { sessionName } from '@/components/meetup/sessionName'
import { sessionPlan } from '@/lib/meetup-sessions'
import { getPublicPoll } from '@/lib/services/group-poll'
import { currentMember, currentViewer } from '@/lib/services/meetup-auth'
import { getGroupForPoll, nextGroupSession } from '@/lib/services/meetup-hub'
import { getRecapForViewer, type RecapItemView } from '@/lib/services/meetup-recap'
import { RecapDemo, hostOf, isWebLink } from './RecapDemo'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const poll = await getPublicPoll((await params).slug)
  return { title: poll ? `${poll.title}: the recap` : 'Recap', robots: { index: false, follow: false } }
}

/** "Claude Code, Cursor and Vercel." One tool per item, in the host's order, named as a link when it has one. */
function ToolNames({ tools }: { tools: RecapItemView[] }) {
  return (
    <p className="mr-tools">
      {tools.map((t, i) => {
        const link = t.links.find(l => isWebLink(l.url))
        return (
          <Fragment key={t.id}>
            {i === 0 ? '' : i === tools.length - 1 ? ' and ' : ', '}
            {link
              ? <a href={link.url} target="_blank" rel="noopener noreferrer nofollow">{t.title}<span className="sr-only"> (opens in a new tab)</span></a>
              : t.title}
          </Fragment>
        )
      })}
      .
    </p>
  )
}


/**
 * What happened at one session. The service decides what this viewer may see and has already
 * dropped everything else: a public recap arrives without costs, members only items, members only
 * screenshots and handles, and held back or unticked items never arrive at all. Nothing here
 * filters for safety, it only lays out what came.
 */
export default async function RecapPage({ params, searchParams }: Props) {
  const { slug } = await params
  const query = await searchParams
  const [poll, group] = await Promise.all([getPublicPoll(slug), getGroupForPoll(slug)])
  if (!poll || !group) notFound()

  const viewer = await currentViewer(group.id)
  const [member, result, next] = await Promise.all([currentMember(group.id), getRecapForViewer(slug, viewer), nextGroupSession(group.id)])
  const hubHref = `/meet/hub/${group.slug}`
  const nav = {
    nextSessionHref: next && next.slug !== slug ? nextSessionHref(next) : null,
    session: { slug, current: 'recap' as const, hasPlan: sessionPlan(slug) !== null, recapHref: `/meet/${slug}/recap`, tz: null as string | null },
    hostLink: viewer.host ? { href: `/dashboard/meetups/${poll.id}/recap`, label: 'Edit this recap' } : null,
  }

  if (result.access === 'none' && result.exists) {
    return (
      <HubShell group={group} member={member} {...nav}>
        <div className="bk-grid">
          <div className="bk-intro">
            <h1 className="bk-h1 bk-h1-quiet">This recap is for members</h1>
            <p className="bk-lead">Sign in with the email you used to save your seat. We’ll send you a link, so there’s no password to remember.</p>
          </div>
          <div className="bk-step">
            <SignInForm group={group.slug} groupName={group.name} idPrefix="r" hint="The one you used to save your seat.">
              <p className="bk-copy mh-after">Not a member yet? Alex adds people after they come to a session.</p>
            </SignInForm>
          </div>
        </div>
      </HubShell>
    )
  }

  if (result.access === 'none') {
    const plan = sessionPlan(slug)
    return (
      <HubShell group={group} member={member} {...nav}>
        <div className="bk-grid">
          <div className="bk-intro">
            <Breadcrumbs items={[{ label: group.name, href: hubHref }, { label: 'Recap' }]} />
            <h1 className="bk-h1 bk-h1-quiet">{poll.title}</h1>
            <p className="bk-lead">Alex is writing this one up. It goes up within two days of the session.</p>
          </div>
          <div className="bk-step">
            <EmptyNote
              title="Not up yet"
              body="Each demo goes up with its links and a screenshot, along with the tools people named and what we agreed."
              link={member ? { href: hubHref, label: 'See the other recaps' } : plan ? { href: `/meet/${slug}/session`, label: 'See the plan for the hour' } : undefined}
            />
          </div>
        </div>
      </HubShell>
    )
  }

  const { recap, access } = result
  const tzParam = firstParam(query.tz)
  const tz = tzParam && isIanaZone(tzParam) ? tzParam : null
  const zone = tz ?? poll.timezone
  const session = sessionName(recap.order)

  const items = [...recap.items].sort((a, b) => a.position - b.position)
  const demos = items.filter(i => i.kind === 'demo')
  const topics = items.filter(i => i.kind === 'topic')
  const tools = items.filter(i => i.kind === 'tool')
  const costs = access === 'full' ? items.filter(i => i.kind === 'cost') : []
  const decisions = items.filter(i => i.kind === 'decision')
  const shared = items.filter(i => i.kind === 'link')

  const costGroups = new Map<string, RecapItemView[]>()
  for (const c of costs) costGroups.set(c.member?.name ?? '', [...(costGroups.get(c.member?.name ?? '') ?? []), c])

  const sections = [
    demos.length > 0 && { id: 'demos', label: 'Demos' },
    topics.length > 0 && { id: 'talked', label: 'Talked about' },
    tools.length > 0 && { id: 'tools', label: 'Tools' },
    costs.length > 0 && { id: 'costs', label: 'Costs' },
    decisions.length > 0 && { id: 'agreed', label: 'Agreed' },
    shared.length > 0 && { id: 'links', label: 'Links' },
  ].filter((s): s is { id: string; label: string } => !!s)

  const isPublic = recap.visibility === 'public'

  return (
    <HubShell group={group} member={member} fact={isPublic ? 'Shared by link' : 'Members only'} {...nav}>
      <RecapStyles />
      <VisitorTimezone current={tz} />
      <div className="bk-grid mr-page">
        <div className="bk-intro">
          <Breadcrumbs items={[{ label: group.name, href: hubHref }, { label: session.short }]} />
          <h1 className="bk-h1 bk-h1-quiet">What happened at {session.inSentence}</h1>
          {recap.summary && <p className="bk-lead">{recap.summary}</p>}
          {(recap.startsAt || demos.length > 0 || tools.length > 0) && (
            <table className="bk-ledger">
              <caption>The session</caption>
              <tbody>
                {recap.startsAt && <tr><th scope="row">{formatDayLong(recap.startsAt, zone)}</th><td>{formatTime(recap.startsAt, zone)}</td></tr>}
                {demos.length > 0 && <tr className={tools.length === 0 ? 'bk-figure' : undefined}><th scope="row">Demos</th><td>{demos.length}</td></tr>}
                {tools.length > 0 && <tr className="bk-figure"><th scope="row">Tools named</th><td>{tools.length}</td></tr>}
              </tbody>
            </table>
          )}
          {recap.startsAt && <p className="gp-also-lead">{alsoIn(recap.startsAt, zone, MEETUP_ZONES)}</p>}
          {sections.length > 1 && (
            <nav className="mr-toc" aria-label="On this page">
              {sections.map(s => <a key={s.id} className="bk-textlink" href={`#${s.id}`}>{s.label}</a>)}
            </nav>
          )}
        </div>

        <div className="bk-step">
          {!recap.publishedAt && <p className="mr-draft">Not published yet. Only you can see this draft.</p>}

          {demos.length > 0 && (
            <section className="ms-section mr-section" id="demos" aria-labelledby="r-demos">
              <h2 id="r-demos" className="bk-h2">Demos</h2>
              <p className="bk-copy">In the order they ran, each from the presenter’s own screen, cropped to what they shared.</p>
              <ol className="mr-demos">
                {demos.map(d => <RecapDemo key={d.id} slug={slug} item={d} />)}
              </ol>
            </section>
          )}

          {topics.length > 0 && (
            <section className="ms-section mr-section" id="talked" aria-labelledby="r-talked">
              <h2 id="r-talked" className="bk-h2">What we talked about</h2>
              <ul className="mr-shared">
                {topics.map(t => <li key={t.id}><b>{t.title}</b>{t.body && <p>{t.body}</p>}</li>)}
              </ul>
            </section>
          )}

          {tools.length > 0 && (
            <section className="ms-section mr-section" id="tools" aria-labelledby="r-tools">
              <h2 id="r-tools" className="bk-h2">Tools named</h2>
              <ToolNames tools={tools} />
              {access === 'full' && <p className="bk-copy"><a className="bk-textlink" href={`${hubHref}/resources`}>See each one, with its link and where it fits, in Resources</a></p>}
            </section>
          )}

          {costs.length > 0 && (
            <section className="ms-section mr-section" id="costs" aria-labelledby="r-costs">
              <h2 id="r-costs" className="bk-h2">What people pay</h2>
              <p className="bk-copy">As said on the call. Plans are per month.</p>
              {[...costGroups].map(([name, rows]) => (
                <table key={name || 'others'} className="bk-ledger">
                  <caption>{name ? `What ${name} pays` : 'Also said'}</caption>
                  <tbody>
                    {rows.map(c => (
                      <tr key={c.id}>
                        <th scope="row">{c.title}</th>
                        <td>{c.body ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </section>
          )}

          {decisions.length > 0 && (
            <section className="ms-section mr-section" id="agreed" aria-labelledby="r-agreed">
              <h2 id="r-agreed" className="bk-h2">What we agreed</h2>
              <ol className="bk-next">
                {decisions.map(d => <li key={d.id}><div><b>{d.title}</b>{d.body && <span>{d.body}</span>}</div></li>)}
              </ol>
            </section>
          )}

          {shared.length > 0 && (
            <section className="ms-section mr-section" id="links" aria-labelledby="r-links">
              <h2 id="r-links" className="bk-h2">Links shared</h2>
              <ul className="mr-shared">
                {shared.map(s => {
                  const link = s.links.find(l => isWebLink(l.url))
                  const meta = [s.member?.name, link ? hostOf(link.url) : null].filter(Boolean).join(', ')
                  return (
                    <li key={s.id}>
                      {link
                        ? <a className="bk-textlink" href={link.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}<span className="sr-only"> (opens in a new tab)</span></a>
                        : <b>{s.title}</b>}
                      {meta && <span>{meta}</span>}
                      {s.body && <p>{s.body}</p>}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {sections.length === 0 && (
            <EmptyNote title="Nothing written up yet" body="This recap is up, but its demos and notes haven’t been added." />
          )}
        </div>

        <div className="bk-aside">
          {recap.attendees.length > 0 && (
            <section className="mh-aside-block" aria-labelledby="r-who">
              <h2 id="r-who" className="bk-h3">Who was there</h2>
              <ul className="mh-list">
                {recap.attendees.map((a, i) => (
                  <li key={`${a.name}-${i}`}><b>{a.name}</b>{a.note && <span>{a.note}</span>}</li>
                ))}
              </ul>
            </section>
          )}
          <section className="mh-aside-block" aria-labelledby="r-who-sees">
            <h2 id="r-who-sees" className="bk-h3">Who can see this</h2>
            {isPublic ? (
              <>
                <p className="bk-copy">Anyone with the link. Everyone shown on it agreed to share it. What people pay stays with members.</p>
                {access === 'public' && <p className="bk-copy"><a className="bk-textlink" href={`${hubHref}/sign-in`}>Members, sign in for the rest</a></p>}
              </>
            ) : (
              <p className="bk-copy">Members only. It shows other people’s screens, so it stays that way unless everyone on it agrees to share it.</p>
            )}
          </section>
          {next && next.slug !== slug && <NextSession next={next} zone={tz ?? undefined} id="r-next" />}
        </div>
      </div>
    </HubShell>
  )
}
