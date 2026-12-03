'use client'
import { useState, useTransition } from 'react'
import { saveRecapAction, setRecapPublishedAction } from '@/app/dashboard/meetups/[id]/recap/actions'
import { formatDayLong, formatTime } from '@/components/booking/format'
import { GHOST, PANEL, PRIMARY, SECTION_LABEL } from '@/components/dashboard/bookings/styles'

type Visibility = 'members' | 'public'
export type AttendeeInput = { memberId?: string; name: string; note?: string }
type Counts = { demo: number; topic: number; tool: number; cost: number; decision: number; link: number; held: number }

const RADIO = 'mt-0.5 h-5 w-5 shrink-0 accent-[#5a52e0]'
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']

function list(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/**
 * Who can see the recap, the counts, the publish button and the message for the WhatsApp group.
 * The server refuses to publish while any item is unticked, and refuses a public recap until the
 * host confirms that everyone shown in it has agreed. This panel says both before it gets that far.
 */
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
  const [visibility, setVisibility] = useState<Visibility>(saved)
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)
  const confirmed = saved === 'public' && recap.publicConfirmedAt !== null
  const published = recap.publishedAt !== null
  const toTick = recap.uncheckedCount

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

  const saveVisibility = (next: Visibility) =>
    act(
      'visibility',
      () => saveRecapAction({ pollId: recap.pollId, summary: recap.summary, attendees, visibility: next, publicConfirmed: next === 'public' }),
      next === 'public'
        ? `Saved. Anyone with the link can open it${published ? '' : ' once it’s published'}.`
        : `Saved. Only signed in members can open it${published ? '' : ' once it’s published'}.`,
      () => setVisibility(saved),
    )

  const choose = (next: Visibility) => {
    setVisibility(next)
    setMessage('')
    if (next === 'members' && saved !== 'members') saveVisibility('members')
  }

  const publish = () => {
    if (visibility !== saved) return setMessage('Tick “Everyone shown in it has agreed” first, or choose Members.')
    if (toTick > 0) return setMessage(`Not yet. ${toTick} ${toTick === 1 ? 'item still needs' : 'items still need'} your tick.`)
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

  const rows: [string, number][] = [
    ['Demos', counts.demo],
    ['Talked about', counts.topic],
    ['Tools', counts.tool],
    ['Costs', counts.cost],
    ['Agreed', counts.decision],
    ['Links', counts.link],
    ['Held back', counts.held],
  ]

  return (
    <>
      <h2 id="publish-heading" className={SECTION_LABEL}>Publish</h2>
      <div className={`${PANEL} flex flex-col gap-5 p-5 text-sm`}>
        {published && recap.publishedAt && (
          <p className="text-[#e8e8f0]">
            Up since {formatDayLong(recap.publishedAt, zone)}, {formatTime(recap.publishedAt, zone)}. Changes show on the recap as soon as you save them, so hold an item back while you check it.
          </p>
        )}
        <fieldset className="flex min-w-0 flex-col gap-1" disabled={pending}>
          <legend className="mb-1 text-sm font-medium text-[#e8e8f0]">Who can see it</legend>
          <label className="flex min-h-11 items-start gap-3 py-1 text-[#e8e8f0]">
            <input type="radio" name={`vis-${recap.id}`} className={RADIO} checked={visibility === 'members'} onChange={() => choose('members')} />
            <span>Members<span className="block text-[#c8c8d8]">Signed in members of the group.</span></span>
          </label>
          <label className="flex min-h-11 items-start gap-3 py-1 text-[#e8e8f0]">
            <input type="radio" name={`vis-${recap.id}`} className={RADIO} checked={visibility === 'public'} onChange={() => choose('public')} />
            <span>
              Anyone with the link
              <span className="block text-[#c8c8d8]">They see the demos, tools and what was agreed, except anything marked members only. Costs stay with members.</span>
            </span>
          </label>
          {visibility === 'public' && (
            <label className="ml-8 mt-1 flex min-h-11 items-start gap-3 rounded-lg bg-[#d9b87a]/5 p-3 text-[#e8e8f0]">
              <input
                type="checkbox"
                className={RADIO}
                checked={confirmed}
                disabled={confirmed}
                onChange={e => e.target.checked && saveVisibility('public')}
              />
              <span>
                Everyone shown in it has agreed
                <span className="block text-[#c8c8d8]">
                  {shown.length > 0 ? `${list(shown)}. It shows their names and what they shared.` : 'It shows names and what people shared.'}
                </span>
              </span>
            </label>
          )}
        </fieldset>

        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-[#1e1e2e] pt-4 tabular-nums">
          {rows.map(([label, n]) => (
            <div key={label} className="contents">
              <dt className="text-[#c8c8d8]">{label}</dt>
              <dd className="text-right text-[#e8e8f0]">{n}</dd>
            </div>
          ))}
          <div className="contents">
            <dt className={toTick > 0 ? 'text-[#d9b87a]' : 'text-[#c8c8d8]'}>Still to tick</dt>
            <dd className={`text-right ${toTick > 0 ? 'text-[#d9b87a]' : 'text-[#e8e8f0]'}`}>{toTick}</dd>
          </div>
        </dl>

        {published ? (
          <button type="button" className={GHOST} disabled={pending} onClick={() => act('unpublish', () => setRecapPublishedAction(recap.id, { published: false }), 'Taken down. Members see “Not up yet” again.')}>
            {busy === 'unpublish' ? 'Taking it down' : 'Take it down'}
          </button>
        ) : (
          <>
            <button type="button" className={PRIMARY} disabled={pending} aria-describedby="publish-hint" onClick={publish}>
              {busy === 'publish' ? 'Publishing' : 'Publish the recap'}
            </button>
            <p id="publish-hint" className="text-[#c8c8d8]">
              {toTick > 0 ? `Tick the ${toTick} ${toTick === 1 ? 'item' : 'items'} still unchecked, then publish.` : 'Every item is ticked.'}
            </p>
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
