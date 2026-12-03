'use client'
import { useId, useRef, useState, useTransition } from 'react'
import { removeRecapImageAction, uploadRecapImageAction } from '@/app/dashboard/meetups/[id]/recap/actions'
import { GHOST, QUIET } from '@/components/dashboard/bookings/styles'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 2 * 1024 * 1024

/**
 * One screenshot for one recap item. The file goes up as given: there is no cropper, so the
 * warning sits right beside the button. The preview reads through the access checked image route.
 */
export function ScreenshotUpload({
  itemId,
  slug,
  title,
  hasImage,
  version,
  storageNote,
  onChanged,
}: {
  itemId: string
  slug: string
  title: string
  hasImage: boolean
  version: number
  /** Set when uploads are switched off on the server, with the reason to show. */
  storageNote: string | null
  onChanged: () => void
}) {
  const uid = useId()
  const input = useRef<HTMLInputElement>(null)
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null)
  const [message, setMessage] = useState('')

  const run = (what: 'upload' | 'remove', task: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
    setMessage('')
    setBusy(what)
    startTransition(async () => {
      const result = await task()
      setBusy(null)
      setMessage(result.ok ? done : result.error ?? 'That did not work. Try again.')
      if (result.ok) onChanged()
    })
  }

  const pick = (file: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!file) return
    if (!TYPES.includes(file.type)) return setMessage('Use a JPEG, PNG or WebP file.')
    if (file.size > MAX_BYTES) return setMessage('That file is over 2 MB. Save it smaller and try again.')
    const form = new FormData()
    form.append('file', file)
    run('upload', () => uploadRecapImageAction(itemId, form), hasImage ? 'Replaced the screenshot.' : 'Added the screenshot.')
  }

  return (
    <div className="flex w-full flex-col gap-2 sm:w-56 sm:shrink-0">
      <div className="aspect-[16/10] overflow-hidden rounded-lg bg-[#1e1e2e]">
        {hasImage ? (
          // A plain img, so the dashboard cookie goes with the request. next/image would fetch it without one.
          <img src={`/meet/${slug}/recap/image/${itemId}?v=${version}`} alt={`Screenshot for ${title || 'this item'}`} className="block h-full w-full object-cover object-top" />
        ) : (
          <p className="grid h-full place-items-center p-2 text-center text-sm text-[#c8c8d8]">No screenshot</p>
        )}
      </div>
      {storageNote ? (
        <p className="text-sm text-[#d9b87a]">{storageNote}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <label className={`${GHOST} focus-within:ring-2 focus-within:ring-[#8b85ff] ${pending ? 'pointer-events-none opacity-60' : ''}`}>
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-describedby={`${uid}-crop`}
              disabled={pending}
              onChange={e => pick(e.target.files?.[0])}
            />
            {busy === 'upload' ? 'Uploading' : hasImage ? 'Replace the screenshot' : 'Add a screenshot'}
          </label>
          {hasImage && (
            <button type="button" className={QUIET} disabled={pending} onClick={() => run('remove', () => removeRecapImageAction(itemId), 'Removed the screenshot.')}>
              {busy === 'remove' ? 'Removing' : <>Remove<span className="sr-only"> the screenshot</span></>}
            </button>
          )}
        </div>
      )}
      <p id={`${uid}-crop`} className="text-sm text-[#c8c8d8]">
        Crop it to what they shared before you upload: no tabs, bookmarks or call tiles. The site keeps the file exactly as you give it, and a phone photo carries where it was taken, so use a screenshot. JPEG, PNG or WebP, up to 2 MB.
      </p>
      <p role="status" aria-live="polite" className="text-sm text-[#e8e8f0]">{message}</p>
    </div>
  )
}
