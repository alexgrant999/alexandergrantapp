'use client'

import { useEffect, useState } from 'react'
import type { PageImageInfo } from '@/types/page-editor'
import { formatDateTime, ui } from './chrome'
import { Sheet } from './Sheet'
import { setUi, useUi } from './ui'
import { listPictures, placePicture } from './upload'

export function LibrarySheet() {
  const target = useUi(s => s.library)
  const [images, setImages] = useState<PageImageInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!target) return
    let live = true
    setError(null)
    listPictures()
      .then(list => live && setImages(list))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'The picture library did not load.'))
    return () => {
      live = false
    }
  }, [target])

  if (!target) return null
  const close = () => {
    setUi({ library: null })
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-pe-shot="${CSS.escape(target)}"]`)?.focus())
  }

  return (
    <Sheet title="Choose a picture" onClose={close} width="w-[min(560px,100vw)]">
      {error ? <p role="alert" className="m-0 text-[16px] font-bold text-(--pe-warn)">{error}</p> : null}
      {!images && !error ? <p className={`${ui.hint} m-0`} role="status">Loading the pictures</p> : null}
      {images && images.length === 0 ? <p className={`${ui.hint} m-0`}>No pictures yet. Upload one from the slot on the page.</p> : null}
      {images && images.length > 0 ? (
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0">
          {images.map(image => (
            <li key={image.src}>
              <button
                type="button"
                className="group block w-full rounded-[3px] border border-(--pe-edge) bg-(--pe-bar) p-1.5 text-left hover:border-(--pe-pencil) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--pe-pencil)"
                onClick={() => {
                  placePicture(target, image.src)
                  close()
                }}
              >
                <img src={image.src} alt="" loading="lazy" className="aspect-[16/10] w-full rounded-[2px] bg-(--pe-raise) object-cover" />
                <span className="mt-1.5 block truncate text-[14px] text-(--pe-text-2)">
                  {image.uploadedAt ? `Uploaded ${formatDateTime(image.uploadedAt)}` : image.src.split('/').pop()}
                </span>
                <span className="sr-only">Use this picture</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </Sheet>
  )
}
