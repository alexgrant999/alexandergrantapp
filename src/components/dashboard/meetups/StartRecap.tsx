'use client'
import { useState, useTransition } from 'react'
import { saveRecapAction } from '@/app/dashboard/meetups/[id]/recap/actions'
import { PANEL, PRIMARY, SECTION_LABEL } from '@/components/dashboard/bookings/styles'

/** The editor before a recap exists: one button that makes an empty draft for this session. */
export function StartRecap({ pollId }: { pollId: string }) {
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState('')

  const start = () => {
    setMessage('')
    startTransition(async () => {
      const result = await saveRecapAction({ pollId, summary: '', attendees: [], visibility: 'members', publicConfirmed: false })
      if (!result.ok) setMessage(result.error ?? 'That did not work. Try again.')
    })
  }

  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby="start-heading" className="min-w-0">
        <h2 id="start-heading" className={`${SECTION_LABEL} mb-4`}>Demos, tools, costs and what was agreed</h2>
        <div className={`${PANEL} flex flex-col gap-3 p-6 text-sm`}>
          <p className="font-medium text-[#e8e8f0]">Nothing here yet</p>
          <p className="max-w-2xl text-[#c8c8d8]">
            Start the recap, then add a summary, who came, each demo with its screenshot, the tools, what people pay and what was agreed. It stays a draft only you can see until you publish it.
          </p>
          <div className="pt-1">
            <button type="button" className={PRIMARY} disabled={pending} onClick={start}>{pending ? 'Starting' : 'Start the recap'}</button>
          </div>
          <p role="status" aria-live="polite" className="text-[#e8e8f0]">{message}</p>
        </div>
      </section>
      <aside aria-labelledby="start-publish-heading" className="flex flex-col gap-4 self-start">
        <h2 id="start-publish-heading" className={SECTION_LABEL}>Publish</h2>
        <p className={`${PANEL} p-5 text-sm text-[#c8c8d8]`}>Nothing to publish yet. Members see “Not up yet” on the recap page until you do.</p>
      </aside>
    </div>
  )
}
