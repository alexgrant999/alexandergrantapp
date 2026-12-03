'use client'
import { useState, useTransition } from 'react'
import { setRecapPublishedAction } from '@/app/dashboard/meetups/[id]/recap/actions'
import { formatDayLong, formatTime } from '@/components/booking/format'
import { GHOST, PANEL, PRIMARY, SECTION_LABEL } from '@/components/dashboard/bookings/styles'

type Visibility = 'members' | 'public'
export type AttendeeInput = { memberId?: string; name: string; note?: string }
type Counts = { demo: number; topic: number; tool: number; cost: number; decision: number; link: number; held: number }

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']

function list(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/** The publish button and the message for the WhatsApp group. Recaps are for signed in members. */
export function PublishPanel({
  recap,
  attendees,
  counts,
  shown,
  recapUrl,
  zone,
}: {
  recap: { id: string; pollId: string; order: number; summary: string; visibility: string; publicConfirmedAt: string | null; publishedAt: string | null; uncheckedCount: number }
  attendees: AttendeeInput[]
  counts: Counts
  shown: string[]
  recapUrl: string
  zone: string
}) {
  const saved: Visibility = recap.visibility === 'public' ? 'public' : 'members'
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)
  const published = recap.publishedAt !== null

  const act = (key: string, task: () => Promise<{ ok: boolean; error?: string }>, done: string, failed?: () => void) => {
    setMessage('')
    setBusy(key)
    startTransition(async () => {
      const result = await task()
      setBusy(null)
      setMessage(result.ok ? done : result.error ?? 'That did not work. Try again.')
      if (!result.ok) failed?.()
    })
  }

  const publish = () => {
    act(
      'publish',
      () => setRecapPublishedAction(recap.id, { published: true }),
      saved === 'public' ? 'Published. Anyone with the link can open it now.' : 'Published. Members can open it now.',
    )
  }

  const what = list(
    [
      counts.demo > 0 && `${counts.demo} ${counts.demo === 1 ? 'demo' : 'demos'}`,
      counts.topic > 0 && 'what we talked about',
      counts.tool > 0 && 'the tools that came up',
      counts.cost > counts.held && saved === 'members' && 'what people pay',
      counts.decision > 0 && 'what we agreed',
    ].filter((p): p is string => typeof p === 'string'),
  )
  const session = ORDINALS[recap.order - 1] ? `the ${ORDINALS[recap.order - 1]} session` : `session ${recap.order}`
  const whatsapp = `The recap of ${session} is up${what ? `: ${what}` : ''}. ${saved === 'public' ? 'Anyone with the link can open it' : 'Members only, sign in with your email'}: ${recapUrl}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(whatsapp)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setMessage('Could not copy. Select the message and copy it by hand.')
    }
  }

  return (
    <>
      <h2 id="publish-heading" className={SECTION_LABEL}>Publish</h2>
      <div className={`${PANEL} flex flex-col gap-5 p-5 text-sm`}>
        {published && recap.publishedAt && (
          <p className="text-[#e8e8f0]">
            Up since {formatDayLong(recap.publishedAt, zone)}, {formatTime(recap.publishedAt, zone)}. Changes show on the recap as soon as you save them.
          </p>
        )}
        {published ? (
          <button type="button" className={GHOST} disabled={pending} onClick={() => act('unpublish', () => setRecapPublishedAction(recap.id, { published: false }), 'Taken down. Members see “Not up yet” again.')}>
            {busy === 'unpublish' ? 'Taking it down' : 'Take it down'}
          </button>
        ) : (
          <>
            <button type="button" className={PRIMARY} disabled={pending} aria-describedby="publish-hint" onClick={publish}>
              {busy === 'publish' ? 'Publishing' : 'Publish the recap'}
            </button>
            <p id="publish-hint" className="text-[#c8c8d8]">Members see everything here once it’s published, apart from anything you’ve hidden.</p>
          </>
        )}
        <p role="status" aria-live="polite" className="text-[#e8e8f0]">{message}</p>
      </div>

      <div className={`${PANEL} flex flex-col gap-3 p-5 text-sm`}>
        <h3 className="text-sm font-medium text-[#e8e8f0]">For the WhatsApp group</h3>
        <p className="text-[#c8c8d8]">Once it’s up, copy a short message with the link and paste it into the group yourself.</p>
        <p className="select-all whitespace-pre-wrap rounded-lg bg-[#13131a] p-3 text-[#e8e8f0] [overflow-wrap:anywhere]">{whatsapp}</p>
        <button type="button" className={GHOST} disabled={!published} onClick={copy}>
          {copied ? 'Copied' : 'Copy the message'}
        </button>
        {!published && <p className="text-[#c8c8d8]">Ready when the recap is published.</p>}
      </div>
    </>
  )
}
