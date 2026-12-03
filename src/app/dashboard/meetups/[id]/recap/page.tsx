export const dynamic = 'force-dynamic'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { formatDayLong, formatTime, zoneCity } from '@/components/booking/format'
import { RecapEditor } from '@/components/dashboard/meetups/RecapEditor'
import { StartRecap } from '@/components/dashboard/meetups/StartRecap'
import { sessionPlan } from '@/lib/meetup-sessions'
import { getDashboardPoll, pollUrl } from '@/lib/services/group-poll'
import { listMembersForHost } from '@/lib/services/meetup-hub'
import { getRecapForHost, recapImageStorageReady, STORAGE_OFF } from '@/lib/services/meetup-recap'

const LINK = 'inline-flex min-h-11 items-center text-sm font-medium text-[#8b85ff] underline-offset-4 hover:underline'

/**
 * The host's editor for one session's recap. Draft until published. Members read it at
 * /meet/[slug]/recap, and the screenshots go through the access checked image route.
 */
export default async function RecapEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const poll = await getDashboardPoll((await params).id)
  if (!poll) notFound()
  const recap = await getRecapForHost(poll.id)

  // Email stays here on the server: the editor only gets ids, names and handles. The name is the
  // member's own, since the editor saves it into the recap. "(removed)" is added to the option text only.
  const members = recap?.groupId
    ? (await listMembersForHost(recap.groupId))
        .filter(m => m.id && m.state !== 'pending' && m.state !== 'candidate')
        .map(m => ({ id: m.id as string, name: m.name, handle: m.handle ?? '', removed: m.state === 'removed' }))
    : []

  const chosen = poll.options.find(o => o.id === poll.chosenOptionId)
  const when = chosen ? `${formatDayLong(chosen.startsAt, poll.timezone)}, ${formatTime(chosen.startsAt, poll.timezone)} ${zoneCity(poll.timezone)} time` : 'No time settled'
  const state = recap
    ? [recap.publishedAt ? 'Published' : 'Draft', recap.visibility === 'public' ? 'Anyone with the link' : 'Members only', recap.uncheckedCount > 0 && `${recap.uncheckedCount} still to tick`]
    : ['No recap yet']

  return (
    <div className="relative p-5 md:p-8">
      <Link href={`/dashboard/meetups/${poll.id}`} className="inline-flex min-h-11 items-center text-sm text-[#8b85ff] underline-offset-4 hover:underline">Back to the poll</Link>
      <div className="mb-8 mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#e8e8f0]">Recap: {poll.title}</h1>
          <p className="mt-1 text-sm text-[#c8c8d8]">{[when, ...state].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6">
          {sessionPlan(poll.slug) && <Link href={`/dashboard/meetups/${poll.id}/run-sheet`} className={LINK}>Running sheet</Link>}
          {recap && (
            <a href={`/meet/${poll.slug}/recap`} target="_blank" rel="noopener noreferrer" className={LINK}>
              {recap.publishedAt ? 'Open the recap' : 'Preview the recap'}<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>
      {recap ? (
        <RecapEditor
          recap={recap}
          members={members}
          recapUrl={`${pollUrl(poll.slug)}/recap`}
          zone={poll.timezone}
          renderedAt={Date.now()}
          storageNote={recapImageStorageReady() ? null : STORAGE_OFF}
        />
      ) : (
        <StartRecap pollId={poll.id} />
      )}
    </div>
  )
}
