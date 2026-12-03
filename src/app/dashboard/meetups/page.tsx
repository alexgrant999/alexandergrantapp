export const dynamic = 'force-dynamic'
import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { MEETUP_ZONES } from '@/components/booking/zones'
import { sessionPlan } from '@/lib/meetup-sessions'
import { listGroupPolls, ownerWhen } from '@/lib/services/group-poll'
import { listGroups, listMembersForHost } from '@/lib/services/meetup-hub'
import { MembersTable } from '@/components/dashboard/meetups/MembersTable'
import { NewPollForm } from '@/components/dashboard/meetups/NewPollForm'
import { PANEL, SECTION_LABEL } from '@/components/dashboard/bookings/styles'

const ROW_LINK = 'inline-flex min-h-11 items-center text-sm font-medium text-[#8b85ff] underline-offset-4 hover:underline'

export default async function MeetupsPage() {
  const [polls, groups] = await Promise.all([listGroupPolls(), listGroups()])
  // The members query is the one that reads email addresses. It runs here, behind the dashboard sign in, and nowhere a member can reach.
  const hubs = await Promise.all(groups.map(async group => ({ group, rows: await listMembersForHost(group.id) })))

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#e8e8f0]">Meetups</h1>
        <p className="mt-1 text-sm text-[#c8c8d8]">
          Each session has its times and answers, a running sheet and a recap. Members read the recaps on the group’s hub.
        </p>
        {groups.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-x-6">
            {groups.map(g => (
              <a key={g.id} href={`/meet/hub/${g.slug}`} target="_blank" rel="noopener noreferrer" className={`${ROW_LINK} gap-1.5`}>
                Open the {g.name} hub <ExternalLink size={13} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
              </a>
            ))}
          </p>
        )}
      </div>

      <section aria-labelledby="polls-heading" className="mb-10">
        <h2 id="polls-heading" className={`${SECTION_LABEL} mb-4`}>Sessions</h2>
        <div className={`${PANEL} overflow-hidden`}>
          {polls.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-[#c8c8d8]">No sessions yet. Make one below.</p>
          ) : (
            <ul className="divide-y divide-[#1e1e2e]">
              {polls.map(p => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 px-6 py-2 hover:bg-[#1a1a24]">
                  <Link href={`/dashboard/meetups/${p.id}`} className="min-w-0 flex-1 py-2">
                    <p className="font-medium text-[#e8e8f0]">{p.title}</p>
                    <p className="text-sm text-[#c8c8d8] tabular-nums">
                      {p.chosenStartsAt
                        ? <>Settled: <span className="text-[#3ecf8e]">{ownerWhen(p.chosenStartsAt, p.timezone)}</span></>
                        : p.bestStartsAt
                          ? <>Best so far: {ownerWhen(p.bestStartsAt, p.timezone)}</>
                          : 'Waiting for answers'}
                      {' · '}{p.responseCount} {p.responseCount === 1 ? 'answer' : 'answers'}
                      {p.closed && ' · closed'}
                    </p>
                  </Link>
                  <div className="flex flex-wrap gap-x-5">
                    <Link href={`/dashboard/meetups/${p.id}`} className={ROW_LINK}>Times</Link>
                    {sessionPlan(p.slug) && <Link href={`/dashboard/meetups/${p.id}/run-sheet`} className={ROW_LINK}>Running sheet</Link>}
                    <Link href={`/dashboard/meetups/${p.id}/recap`} className={ROW_LINK}>Recap</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {hubs.map(({ group, rows }) => (
        <div key={group.id} className="mb-10">
          <MembersTable group={{ id: group.id, name: group.name }} rows={rows} />
        </div>
      ))}

      <section aria-labelledby="new-heading">
        <h2 id="new-heading" className={`${SECTION_LABEL} mb-4`}>New session</h2>
        <div className={`${PANEL} p-6`}>
          <NewPollForm defaultZone={MEETUP_ZONES[0]} />
        </div>
      </section>
    </div>
  )
}
