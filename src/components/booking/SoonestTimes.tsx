import Link from 'next/link'
import { PendingHint } from './PendingHint'

export type SoonestTime = { href: string; day: string; time: string }

/** The first open times, one tap from the details step, so a phone shows something to book before the month does. */
export function SoonestTimes({ times, level }: { times: SoonestTime[]; level: 2 | 3 }) {
  const Head = level === 3 ? 'h4' : 'h3'
  return (
    <div className="bk-soon">
      <Head className="bk-cal-title">Soonest times</Head>
      <ul className="bk-soon-list">
        {times.map(({ href, day, time }) => (
          <li key={href}>
            <Link className="bk-slot" href={href} prefetch={false} scroll={false} data-pick="soonest">
              <span className="bk-soon-day">{day}</span>{' '}
              <span>{time}</span>
              <PendingHint />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
