'use client'

import type { FieldPath, Shot } from '@/components/landing/types'
import type { PageImageInfo, PageImageListResponse, PageImageUploadResponse } from '@/types/page-editor'
import { getAt, setAt } from './ops'
import { commit, setActiveShot, setUpload, useEditor } from './store'

const MAX_SIDE = 2560
const MAX_BYTES = 4 * 1024 * 1024
const KEEP_AS_IS = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality))
}

/**
 * Makes a picture fit the upload rules in the browser: longest side 2560 and under 4 MB. A file that
 * already fits goes up untouched. GIFs are never redrawn, since that would stop them moving.
 */
export async function preparePicture(file: File): Promise<Blob> {
  if (file.type === 'image/gif') {
    if (file.size > MAX_BYTES) throw new Error('That GIF is over 4 MB. Save a smaller one and try again.')
    return file
  }
  if (!file.type.startsWith('image/')) throw new Error('That file is not a picture. Use a JPEG, PNG, WebP or AVIF.')

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('This browser could not open that picture. Save it as a JPEG or PNG and try again.')
  }
  const longest = Math.max(bitmap.width, bitmap.height)
  if (longest <= MAX_SIDE && file.size <= MAX_BYTES && KEEP_AS_IS.includes(file.type)) {
    bitmap.close()
    return file
  }

  // PNGs may be see-through, so they go to WebP, which keeps that. Photos go to JPEG.
  const type = file.type === 'image/png' || file.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
  let scale = Math.min(1, MAX_SIDE / longest)
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('This browser could not resize the picture.')
      context.imageSmoothingQuality = 'high'
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.88, 0.8, 0.7]) {
        const blob = await canvasBlob(canvas, type, quality)
        if (blob && blob.size <= MAX_BYTES) return blob
      }
      scale *= 0.8
    }
  } finally {
    bitmap.close()
  }
  throw new Error('That picture is too large to bring under 4 MB here. Save a smaller one and try again.')
}

/** Upload with progress. fetch cannot report upload progress, so this uses XMLHttpRequest. */
function send(blob: Blob, name: string, onProgress: (fraction: number) => void): Promise<PageImageInfo> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', '/api/page-images')
    request.responseType = 'json'
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    request.onload = () => {
      const body = request.response as (PageImageUploadResponse & { error?: string }) | null
      if (request.status >= 200 && request.status < 300 && body?.image) resolve(body.image)
      else reject(new Error(body?.error ?? `The upload failed (${request.status}). Try again.`))
    }
    request.onerror = () => reject(new Error('The connection dropped during the upload. Try again.'))
    request.onabort = () => reject(new Error('The upload was stopped.'))
    const form = new FormData()
    form.append('file', blob, name)
    request.send(form)
  })
}

// The last file tried for each slot, so "Try again" needs no second pick.
const lastFile = new Map<FieldPath, File>()

export function retryUpload(path: FieldPath) {
  const file = lastFile.get(path)
  if (file) void uploadInto(path, file)
}

/** Shrinks if needed, uploads, then puts the picture in the slot as one undo step. The description stays. */
export async function uploadInto(path: FieldPath, file: File) {
  lastFile.set(path, file)
  setActiveShot(path)
  setUpload(path, { progress: 0, error: null, busy: true })
  try {
    const blob = await preparePicture(file)
    const image = await send(blob, file.name || 'picture', fraction => setUpload(path, { progress: fraction, error: null, busy: true }))
    setUpload(path, null)
    lastFile.delete(path)
    placePicture(path, image.src)
  } catch (error) {
    setUpload(path, { progress: 0, error: error instanceof Error ? error.message : 'The upload failed. Try again.', busy: false })
  }
}

export function placePicture(path: FieldPath, src: string) {
  // The slot may have been removed while the upload ran.
  if (getAt(useEditor.getState().doc, path) === undefined) return
  commit(c => {
    const current = getAt(c, path) as Shot | undefined
    return setAt(c, path, { image: src, alt: current?.alt ?? '' })
  }, { announce: 'Picture placed. Check its description.' })
}

export async function listPictures(): Promise<PageImageInfo[]> {
  const response = await fetch('/api/page-images', { cache: 'no-store' })
  const body = (await response.json().catch(() => null)) as (PageImageListResponse & { error?: string }) | null
  if (!response.ok || !body?.images) throw new Error(body?.error ?? 'The picture library did not load. Try again.')
  return body.images
}

/** The first picture file on a clipboard or a drop, if any. */
export function pictureFrom(data: DataTransfer | null): File | null {
  if (!data) return null
  for (const file of Array.from(data.files)) if (file.type.startsWith('image/')) return file
  for (const item of Array.from(data.items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) return file
    }
  }
  return null
}
