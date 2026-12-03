import { formatDayLong, formatTime, zoneCity } from '@/components/booking/format'
import { sessionPlan } from '@/lib/meetup-sessions'

type Next = { slug: string; title: string; startsAt: string | null; timezone: string }

export function nextSessionHref(next: Next): string {
  return next.startsAt && sessionPlan(next.slug) ? `/meet/${next.slug}/session` : `/meet/${next.slug}`
}

/**
 * The group's next session, for an aside. The hour is a rough guide, so the time is worded loosely.
 * A plain anchor, so leaving the members area is a full page load.
 */
export function NextSession({ next, zone, id }: { next: Next; zone?: string; id: string }) {
  const tz = zone ?? next.timezone
  const href = nextSessionHref(next)
  return (
    <section className="mh-aside-block" aria-labelledby={id}>
      <h2 id={id} className="bk-h3">Next session</h2>
      <p className="bk-copy"><a className="bk-textlink" href={href}>{next.title}</a></p>
      <p className="bk-copy">
        {next.startsAt
          ? <>{formatDayLong(next.startsAt, tz)}, from around <span className="whitespace-nowrap">{formatTime(next.startsAt, tz)}</span> {zoneCity(tz)} time.</>
          : 'The time isn’t settled yet. Say which times suit you.'}
      </p>
    </section>
  )
}
