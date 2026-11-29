export const dynamic = 'force-dynamic'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { formatDayLong, formatTime, zoneCity } from '@/components/booking/format'
import { MEETUP_ZONES } from '@/components/booking/zones'
import { PANEL, SECTION_LABEL } from '@/components/dashboard/bookings/styles'
import { sessionPlan, type SessionNote } from '@/lib/meetup-sessions'
import { getDashboardPoll, sessionUrl } from '@/lib/services/group-poll'

const TH = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-[#c8c8d8]'
const TD = 'px-4 py-3 align-top text-[#c8c8d8]'

function Notes({ id, title, rows }: { id: string; title: string; rows: SessionNote[] }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={`${SECTION_LABEL} mb-4`}>{title}</h2>
      <div className={`${PANEL} overflow-x-auto`}>
        <table className="w-full text-sm">
          <tbody>
            {rows.map(r => (
              <tr key={r.when} className="border-b border-[#1e1e2e] last:border-0">
                <th scope="row" className="w-56 px-4 py-3 text-left align-top font-medium text-[#e8e8f0]">{r.when}</th>
                <td className={TD}>{r.task}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/**
 * The host's running sheet for a meetup session: what to do before, the hour minute by
 * minute on Alex's clock and the group's, who is showing something, and what to do when
 * it goes sideways. The people and counts come live from the poll's answers.
 */
export default async function RunSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const poll = await getDashboardPoll((await params).id)
  const plan = poll ? sessionPlan(poll.slug) : null
  if (!poll || !plan) notFound()

  const chosen = poll.options.find(o => o.id === poll.chosenOptionId)
  const start = chosen ? new Date(chosen.startsAt).getTime() : null
  const groupZone = MEETUP_ZONES[0]
  const at = (minutes: number, zone: string) => (start === null ? '' : formatTime(new Date(start + minutes * 60_000), zone))

  const coming = chosen ? poll.responses.filter(r => r.yes.includes(chosen.id) || r.maybe.includes(chosen.id)) : poll.responses
  // Alex opens, so a broken first demo is the host's problem and the length is set by example. Then sign-up order.
  const presenters = coming.filter(r => r.interests?.includes('demo')).sort((a, b) => Number(/^alex\b/i.test(b.name)) - Number(/^alex\b/i.test(a.name)))
  const showing = presenters.slice(0, plan.demoSlots)
  const waiting = presenters.slice(plan.demoSlots)
  const demos = plan.segments.find(s => s.title === 'Show and tell')
  const slot = demos ? Math.floor(demos.minutes / plan.demoSlots) : 0

  return (
    <div className="p-8">
      <Link href={`/dashboard/meetups/${poll.id}`} className="text-sm text-[#8b85ff] underline-offset-4 hover:underline">Back to the poll</Link>
      <div className="mb-8 mt-3">
        <h1 className="text-2xl font-bold text-[#e8e8f0]">Running sheet: {poll.title}</h1>
        <p className="mt-1 text-sm text-[#c8c8d8]">
          {chosen
            ? `${formatDayLong(chosen.startsAt, poll.timezone)}, ${formatTime(chosen.startsAt, poll.timezone)} ${zoneCity(poll.timezone)} time · ${formatDayLong(chosen.startsAt, groupZone)}, ${formatTime(chosen.startsAt, groupZone)} ${zoneCity(groupZone)} time · ${coming.length} coming`
            : 'No time settled yet. Pick one on the poll and the clock times fill in.'}
        </p>
        <p className="mt-1 text-sm text-[#c8c8d8]">
          Theme: {plan.theme}. Session page: <a className="text-[#8b85ff] underline-offset-4 hover:underline" href={sessionUrl(poll.slug)} target="_blank" rel="noopener noreferrer">{sessionUrl(poll.slug)}<span className="sr-only"> (opens in a new tab)</span></a>
        </p>
        {!poll.meetingUrl && (
          <p className="mt-3 text-sm font-medium text-[#d9b87a]">There is no meeting link on this poll yet, so the session page and the calendar file have nowhere to join.</p>
        )}
      </div>

      <div className="flex flex-col gap-10">
        <Notes id="before-heading" title="Before" rows={plan.before} />

        <section aria-labelledby="hour-heading">
          <h2 id="hour-heading" className={`${SECTION_LABEL} mb-4`}>The hour</h2>
          <div className={`${PANEL} overflow-x-auto`}>
            <table className="w-full min-w-[60rem] text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2e]">
                  <th scope="col" className={TH}>{zoneCity(poll.timezone)}</th>
                  <th scope="col" className={TH}>{zoneCity(groupZone)}</th>
                  <th scope="col" className={TH}>Min</th>
                  <th scope="col" className={TH}>Part</th>
                  <th scope="col" className={TH}>Who</th>
                  <th scope="col" className={TH}>On screen</th>
                  <th scope="col" className={TH}>Host cue</th>
                </tr>
              </thead>
              <tbody>
                {plan.segments.map(s => (
                  <tr key={s.start} className="border-b border-[#1e1e2e] last:border-0">
                    <td className={`${TD} whitespace-nowrap font-medium tabular-nums text-[#e8e8f0]`}>{at(s.start, poll.timezone) || `+${s.start}`}</td>
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>{at(s.start, groupZone)}</td>
                    <td className={`${TD} tabular-nums`}>{s.minutes}</td>
                    <th scope="row" className="px-4 py-3 text-left align-top font-medium text-[#e8e8f0]">{s.title}</th>
                    <td className={TD}>{s.lead}</td>
                    <td className={TD}>{s.screen}</td>
                    <td className={`${TD} min-w-80`}>{s.cue}</td>
                  </tr>
                ))}
                <tr>
                  <td className={`${TD} whitespace-nowrap font-medium tabular-nums text-[#e8e8f0]`}>{at(poll.durationMinutes, poll.timezone) || `+${poll.durationMinutes}`}</td>
                  <td className={`${TD} whitespace-nowrap tabular-nums`}>{at(poll.durationMinutes, groupZone)}</td>
                  <td className={`${TD} tabular-nums`}>15</td>
                  <th scope="row" className="px-4 py-3 text-left align-top font-medium text-[#e8e8f0]">Open room</th>
                  <td className={TD}>Whoever stays</td>
                  <td className={TD}>Anything</td>
                  <td className={TD}>Off the record and off the clock. Pick up whatever got parked. Leave by the quarter hour.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {demos && (
          <section aria-labelledby="demo-heading">
            <h2 id="demo-heading" className={`${SECTION_LABEL} mb-4`}>Show and tell order</h2>
            <div className={`${PANEL} p-6 text-sm text-[#c8c8d8]`}>
              {showing.length === 0 ? (
                <p>Nobody has ticked “Showing something I’ve built” yet. Ask for three presenters when you send the settled time.</p>
              ) : (
                <ol className="flex flex-col gap-2">
                  {showing.map((r, i) => (
                    <li key={r.id} className="flex flex-wrap gap-x-4">
                      <span className="w-40 tabular-nums text-[#e8e8f0]">{at(demos.start + i * slot, poll.timezone) || `+${demos.start + i * slot}`} to {at(demos.start + (i + 1) * slot, poll.timezone) || `+${demos.start + (i + 1) * slot}`}</span>
                      <span className="font-medium text-[#e8e8f0]">{r.name}</span>
                      {r.note && <span>{r.note}</span>}
                    </li>
                  ))}
                </ol>
              )}
              {showing.length > 0 && showing.length < plan.demoSlots && (
                <p className="mt-4">{plan.demoSlots - showing.length} {plan.demoSlots - showing.length === 1 ? 'slot is' : 'slots are'} still open. Ask the group, or let the demos you have run longer.</p>
              )}
              {waiting.length > 0 && <p className="mt-4">First on the list for next time: {waiting.map(r => r.name).join(', ')}.</p>}
              <p className="mt-4">{slot} minutes each: five to show, two for questions. These ticked “Showing something I’ve built”. Confirm with each of them two days before.</p>
            </div>
          </section>
        )}

        <section aria-labelledby="questions-heading">
          <h2 id="questions-heading" className={`${SECTION_LABEL} mb-4`}>Working session questions</h2>
          <ol className={`${PANEL} flex list-decimal flex-col gap-3 p-6 pl-10 text-sm text-[#e8e8f0]`}>
            {plan.workingQuestions.map(q => <li key={q}>{q}</li>)}
          </ol>
        </section>

        <Notes id="ifs-heading" title="If it goes sideways" rows={plan.ifs} />
        <Notes id="after-heading" title="After" rows={plan.after} />
      </div>
    </div>
  )
}
