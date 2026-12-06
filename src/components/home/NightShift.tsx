import { NIGHT_SHIFT, type NightShiftEntry } from '@/lib/night-shift'

const MIN_ENTRIES = 4
const SHOWN = 8
const IN_HERO = 3

/** The day book, its strip in the hero and its menu link only appear once there is enough real work to show. */
export const hasNightShift = NIGHT_SHIFT.length >= MIN_ENTRIES

const dayFormat = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function stamp(e: NightShiftEntry) {
  return `${e.date}T${e.time ?? '00:00'}`
}

// The record is typed with straight apostrophes. The page sets them as typographic ones.
const curl = (text: string) => text.replace(/'/g, '\u2019')

function latest(count: number) {
  return [...NIGHT_SHIFT].sort((a, b) => stamp(b).localeCompare(stamp(a))).slice(0, count)
}

function When({ e }: { e: NightShiftEntry }) {
  return <time dateTime={e.time ? `${e.date}T${e.time}` : e.date}>{dayFormat.format(new Date(`${e.date}T00:00:00Z`))}</time>
}

// The full day book: dated lines of routine work that agents and scheduled jobs did for clients. A record, never a live feed.
export function NightShift() {
  if (!hasNightShift) return null
  return (
    <table className="daybook">
      <caption>From my change logs and run records. Client names are left out. Times are New York time.</caption>
      <thead>
        <tr><th scope="col">Date</th><th scope="col">For</th><th scope="col">What was done</th></tr>
      </thead>
      <tbody>
        {latest(SHOWN).map(e => (
          <tr key={`${stamp(e)}-${e.did}`}>
            <td className="db-date">
              <When e={e} />
              {e.time && <span className="db-time"><span className="sr-only">, </span>{e.time}<span className="sr-only"> New York time</span></span>}
            </td>
            <td className="db-for">{curl(e.client)}</td>
            <td>{curl(e.did)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// The three latest lines of the same record, set along the foot of the hero.
export function NightShiftLatest() {
  if (!hasNightShift) return null
  return (
    <ol>
      {latest(IN_HERO).map(e => (
        <li key={`${stamp(e)}-${e.did}`}>
          <p className="log-when">
            <When e={e} />
            {e.time && <span><span className="sr-only">, </span>{e.time}<span className="sr-only"> New York time</span></span>}
          </p>
          <p className="log-did">{curl(e.did)}</p>
          <p className="log-for">For {curl(e.client.charAt(0).toLowerCase() + e.client.slice(1))}</p>
        </li>
      ))}
    </ol>
  )
}
