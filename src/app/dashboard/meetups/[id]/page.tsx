export const dynamic = 'force-dynamic'
import { notFound } from 'next/navigation'
import { sessionPlan } from '@/lib/meetup-sessions'
import { getDashboardPoll, sessionUrl } from '@/lib/services/group-poll'
import { zoneCity } from '@/components/booking/format'
import { SessionNav } from '@/components/dashboard/meetups/SessionNav'
import { PollManager } from '@/components/dashboard/meetups/PollManager'

export default async function MeetupPollPage({ params }: { params: Promise<{ id: string }> }) {
  const poll = await getDashboardPoll((await params).id)
  if (!poll) notFound()
  const hasPlan = sessionPlan(poll.slug) !== null

  return (
    <div className="p-8">
      <SessionNav poll={poll} current="times" />
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#e8e8f0]">{poll.title}</h1>
        <p className="mt-1 text-sm text-[#c8c8d8]">
          {poll.responses.length} {poll.responses.length === 1 ? 'answer' : 'answers'} · times shown in {zoneCity(poll.timezone)} time
          {poll.closed && ' · closed to new answers'}
        </p>
      </div>
      <PollManager poll={poll} sessionUrl={hasPlan ? sessionUrl(poll.slug) : undefined} />
    </div>
  )
}
