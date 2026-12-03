import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { BookingShell } from '@/components/booking/BookingShell'
import { TimezonePicker } from '@/components/booking/TimezonePicker'
import { VisitorTimezone } from '@/components/booking/VisitorTimezone'
import { alsoIn, firstParam, formatDayLong, formatDayShort, formatTime, isIanaZone, zoneCity } from '@/components/booking/format'
import { MEETUP_ZONES } from '@/components/booking/zones'
import { sessionPlan } from '@/lib/meetup-sessions'
import { googleCalendarTemplateUrl } from '@/lib/services/booking-email'
import { findOwnResponse, getPublicPoll, sessionUrl } from '@/lib/services/group-poll'
import { viewerForPoll } from '@/lib/services/meetup-auth'
import { getRecapForViewer } from '@/lib/services/meetup-recap'
import { POLL_COOKIE_PREFIX, inviterName } from '@/lib/validators/group-poll'
import { PollStyles } from '../PollStyles'
import { InvitePanel } from './InvitePanel'
import { JoinForm } from './JoinForm'
import { SessionStyles } from './SessionStyles'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const plan = sessionPlan(slug)
  const poll = plan ? await getPublicPoll(slug) : null
  if (!plan || !poll) return { title: 'Meetup', robots: { index: false, follow: false } }
  const title = `${poll.title}: the plan for the hour`
  return {
    title,
    description: plan.lead,
    openGraph: { title, description: plan.lead },
    robots: { index: false, follow: false },
  }
}

/** The recap's address once one is up, for members or for anyone with the link. Never breaks this page. */
async function publishedRecapHref(slug: string): Promise<string | null> {
  try {
    const result = await getRecapForViewer(slug, await viewerForPoll(slug))
    return result.access !== 'none' || result.exists ? `/meet/${slug}/recap` : null
  } catch (err) {
    console.error('[meet] looking up the recap failed', err)
    return null
  }
}

/**
 * What a meetup session is about and how the hour runs, for the people coming and
 * anyone they pass the link to. Every clock time is on the visitor's own zone (?tz=),
 * the same as the poll page. A guest can take a seat here without reading the poll.
 */
export default async function SessionPage({ params, searchParams }: Props) {
  const { slug } = await params
  const query = await searchParams
  const plan = sessionPlan(slug)
  const poll = plan ? await getPublicPoll(slug) : null
  if (!plan || !poll) notFound()

  const tzParam = firstParam(query.tz)
  const tz = tzParam && isIanaZone(tzParam) ? tzParam : null
  const zone = tz ?? poll.timezone
  const inviter = inviterName(firstParam(query.from))
  const pollHref = `/meet/${slug}${tz ? `?tz=${encodeURIComponent(tz)}` : ''}`

  const jar = await cookies()
  const [own, recapHref] = await Promise.all([
    findOwnResponse(slug, jar.get(`${POLL_COOKIE_PREFIX}${slug}`)?.value ?? null),
    publishedRecapHref(slug),
  ])

  const chosen = poll.options.find(o => o.id === poll.chosenOptionId)
  const coming = chosen ? [...chosen.tally.yes, ...chosen.tally.maybe] : []
  const joined = !!chosen && !!own && (own.yes.includes(chosen.id) || own.maybe.includes(chosen.id))
  const start = chosen ? new Date(chosen.startsAt).getTime() : null
  const clock = (minutes: number) => (start === null ? `${minutes} min in` : formatTime(new Date(start + minutes * 60_000), zone))

  // The invite always carries the time the group thinks in, whatever clock this visitor is on.
  const inviteWhen = chosen
    ? `It’s on ${formatDayShort(chosen.startsAt, poll.timezone)} at ${formatTime(chosen.startsAt, poll.timezone)} ${zoneCity(poll.timezone)} time (${alsoIn(chosen.startsAt, poll.timezone, MEETUP_ZONES)})`
    : 'The time is being settled now'

  return (
    <BookingShell
      folio={plan.theme}
      step={chosen ? formatDayLong(chosen.startsAt, zone) : 'Time not settled yet'}
      back={{ href: pollHref, label: 'Times and answers' }}
      intro={
        <>
          <PollStyles />
          <SessionStyles />
          <VisitorTimezone current={tz} />
          <h1 className="bk-h1">{poll.title}</h1>
          <p className="bk-lead">{inviter ? `${inviter} asked for you to be here. ` : ''}{plan.lead}</p>
          {recapHref && <p className="bk-copy"><a className="bk-textlink" href={recapHref}>Read what happened at this session</a></p>}

          {chosen ? (
            <>
              <table className="bk-ledger">
                <caption>When</caption>
                <tbody>
                  <tr><th scope="row">{formatDayLong(chosen.startsAt, zone)}</th><td>{formatTime(chosen.startsAt, zone)}</td></tr>
                  <tr className="bk-figure"><th scope="row">Coming so far</th><td>{coming.length}</td></tr>
                </tbody>
              </table>
              <p className="gp-also-lead">{alsoIn(chosen.startsAt, zone, MEETUP_ZONES)}</p>
              <div className="bk-actions">
                {joined
                  ? <a className="bk-button" href={`/meet/${slug}/ics`}>Add to my calendar</a>
                  : <a className="bk-button" href="#seat">Save my seat</a>}
                {!joined && <a className="bk-textlink" href={`/meet/${slug}/ics`}>Add to my calendar</a>}
                <a
                  className="bk-textlink"
                  href={googleCalendarTemplateUrl({
                    title: poll.title,
                    start: new Date(chosen.startsAt),
                    end: new Date(chosen.endsAt),
                    details: [plan.lead, sessionUrl(slug)].join('\n\n'),
                    location: poll.meetingUrl ?? '',
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Google Calendar<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </div>
              <p className="bk-copy">
                {poll.meetingUrl
                  ? <>Join here: <a className="bk-textlink" href={poll.meetingUrl} style={{ overflowWrap: 'anywhere' }}>{poll.meetingUrl}</a></>
                  : 'It’s online. The link to join goes on this page before the day.'}
              </p>
              <TimezonePicker current={zone} />
            </>
          ) : (
            <div className="bk-actions">
              <a className="bk-button" href={pollHref}>Mark the times you can make</a>
            </div>
          )}
        </>
      }
      aside={
        coming.length > 0 ? (
          <section aria-labelledby="ms-who">
            <h2 id="ms-who" className="bk-h3">Who’s coming</h2>
            <ul className="gp-people">
              {coming.map((name, i) => <li key={`${name}-${i}`}><b>{name}</b></li>)}
            </ul>
          </section>
        ) : undefined
      }
    >
      <section className="ms-section" aria-labelledby="ms-hour">
        <h2 id="ms-hour" className="bk-h2">The hour</h2>
        <p className="bk-copy">{plan.segments.length} parts, and it ends on the hour.{start !== null ? ` Times are in ${zoneCity(zone)} time.` : ''}</p>
        <ol className="ms-run">
          {plan.segments.map(s => (
            <li key={s.start}>
              <div className="ms-when">
                <span className="ms-clock">{clock(s.start)}</span>
                <span className="ms-mins">{s.minutes} min</span>
              </div>
              <div>
                <b>{s.title}</b>
                <p>{s.summary}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="bk-copy">{plan.hostDemo}</p>
      </section>

      <section className="ms-section" aria-labelledby="ms-work">
        <h2 id="ms-work" className="bk-h2">What we’re working on</h2>
        <p className="bk-copy">{plan.topicsIntro}</p>
        <div className="ms-topics">
          {plan.topics.map(t => (
            <article key={t.title} className="ms-topic">
              <h3 className="bk-h3">{t.title}</h3>
              <p>{t.body}</p>
              <ul className="ms-qs" aria-label="Questions for the room">
                {t.questions.map(q => <li key={q}>{q}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="ms-section" aria-labelledby="ms-ready">
        <h2 id="ms-ready" className="bk-h2">Come ready</h2>
        <ol className="bk-next">
          {plan.ready.map(r => <li key={r.title}><div><b>{r.title}</b><span>{r.body}</span></div></li>)}
        </ol>
      </section>

      <section className="ms-section" aria-labelledby="ms-rules">
        <h2 id="ms-rules" className="bk-h2">How the room runs</h2>
        <ul className="ms-rules">
          {plan.rules.map(r => <li key={r}>{r}</li>)}
        </ul>
      </section>

      {chosen && (
        <section id="seat" className="ms-section" aria-labelledby="ms-seat">
          <h2 id="ms-seat" className="bk-h2">{joined ? 'Your seat' : 'Save your seat'}</h2>
          {poll.closed && !joined ? (
            <p className="bk-copy">Seats for this one have closed.</p>
          ) : (
            <JoinForm
              slug={slug}
              chosenId={chosen.id}
              joined={joined}
              ownName={own?.name ?? ''}
              ownDetails={{
                email: own?.email ?? '',
                phone: own?.phone ?? '',
                interests: own?.interests ?? [],
                experience: own?.experience ?? '',
                note: own?.note ?? '',
              }}
              invitedBy={inviter}
              pollHref={pollHref}
            />
          )}
        </section>
      )}

      <section id="invite" className="ms-section" aria-labelledby="ms-bring">
        <h2 id="ms-bring" className="bk-h2">Bring someone</h2>
        <p className="bk-copy">The room gets better with every person who runs these tools for real. Friends, people you work with, the one who keeps sending you screenshots of their setup. Pass this on and they can take a seat from the same page.</p>
        <InvitePanel url={sessionUrl(slug)} title={poll.title} when={inviteWhen} ownName={own?.name ?? ''} />
      </section>
    </BookingShell>
  )
}
