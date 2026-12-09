import crypto from 'node:crypto'
import { del, get, put } from '@vercel/blob'
import { prisma } from '@/lib/db/prisma'
import { MEDIA_NAME_RE, PUBLIC_PICTURES } from '@/lib/validators/page-content'
import type { PageImageInfo } from '@/types/page-editor'

/**
 * Pictures for the page editor. Uploads go to the same Vercel Blob store as the recap
 * screenshots, under page-images/, with a PageImage row each. The row is what makes a file
 * servable: /media/<name> only streams a key that has one.
 *
 * Server only. Without BLOB_READ_WRITE_TOKEN an upload refuses with STORAGE_OFF, /media answers
 * 404, and the list still offers the pictures in /public.
 */

export const PAGE_IMAGE_MAX_BYTES = 4 * 1024 * 1024
/** Bigger than this, a side or in total, and the image optimizer struggles, so the upload is refused. */
export const PAGE_IMAGE_MAX_SIDE = 12_000
export const PAGE_IMAGE_MAX_PIXELS = 40_000_000
export const PAGE_IMAGE_PREFIX = 'page-images/'

export const STORAGE_OFF = 'Picture uploads are not set up yet. Add BLOB_READ_WRITE_TOKEN in Vercel and redeploy. The pictures already on the site still work.'

export const PUBLIC_PAGE_IMAGES: readonly PageImageInfo[] = PUBLIC_PICTURES.map(p => ({ ...p, uploadedAt: null }))

export type PageImageFormat = { contentType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif' | 'image/gif'; ext: 'jpg' | 'png' | 'webp' | 'avif' | 'gif' }
export type SniffedPageImage = PageImageFormat & { width: number | null; height: number | null }

function u16be(b: Uint8Array, i: number): number {
  return (b[i] << 8) | b[i + 1]
}
function u16le(b: Uint8Array, i: number): number {
  return b[i] | (b[i + 1] << 8)
}
function u32be(b: Uint8Array, i: number): number {
  return ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3])
}
function u32le(b: Uint8Array, i: number): number {
  return ((b[i + 3] << 24) >>> 0) + ((b[i + 2] << 16) | (b[i + 1] << 8) | b[i])
}
function u24le(b: Uint8Array, i: number): number {
  return b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
}
function ascii(b: Uint8Array, i: number, n: number): string {
  return String.fromCharCode(...b.subarray(i, i + n))
}

function size(format: PageImageFormat, width: number, height: number, swap = false): SniffedPageImage {
  const ok = Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0
  if (!ok) return { ...format, width: null, height: null }
  return swap ? { ...format, width: height, height: width } : { ...format, width, height }
}

const JPEG: PageImageFormat = { contentType: 'image/jpeg', ext: 'jpg' }
const PNG: PageImageFormat = { contentType: 'image/png', ext: 'png' }
const WEBP: PageImageFormat = { contentType: 'image/webp', ext: 'webp' }
const AVIF: PageImageFormat = { contentType: 'image/avif', ext: 'avif' }
const GIF: PageImageFormat = { contentType: 'image/gif', ext: 'gif' }
const UNKNOWN_SIZE = { width: null, height: null }

/**
 * The type of a JPEG, PNG, WebP, AVIF or GIF read from its own bytes, with its size where the
 * header gives it. Null for anything else, SVG included, so neither the file name nor the type
 * the browser claims ever decides how a file is served.
 */
export function sniffPageImage(b: Uint8Array): SniffedPageImage | null {
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    if (b.length < 24 || ascii(b, 12, 4) !== 'IHDR') return { ...PNG, ...UNKNOWN_SIZE }
    return size(PNG, u32be(b, 16), u32be(b, 20))
  }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return jpegSize(b)
  if (b.length >= 6 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a')) {
    if (b.length < 10) return { ...GIF, ...UNKNOWN_SIZE }
    return size(GIF, u16le(b, 6), u16le(b, 8))
  }
  if (b.length >= 16 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return webpSize(b)
  if (b.length >= 16 && ascii(b, 4, 4) === 'ftyp' && isAvifBrand(b)) {
    const dims = avifSize(b)
    return dims ? size(AVIF, dims.width, dims.height, dims.swap) : { ...AVIF, ...UNKNOWN_SIZE }
  }
  return null
}

function webpSize(b: Uint8Array): SniffedPageImage {
  if (b.length < 30) return { ...WEBP, ...UNKNOWN_SIZE }
  const chunk = ascii(b, 12, 4)
  if (chunk === 'VP8 ' && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
    return size(WEBP, u16le(b, 26) & 0x3fff, u16le(b, 28) & 0x3fff)
  }
  if (chunk === 'VP8L' && b[20] === 0x2f) {
    const width = 1 + (((b[22] & 0x3f) << 8) | b[21])
    const height = 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6))
    return size(WEBP, width, height)
  }
  if (chunk === 'VP8X') return size(WEBP, u24le(b, 24) + 1, u24le(b, 27) + 1)
  return { ...WEBP, ...UNKNOWN_SIZE }
}

/**
 * Walks the JPEG markers to the frame header. An Exif orientation of 5 to 8 means the picture is
 * shown turned a quarter, which browsers and the image optimizer both do, so width and height swap.
 */
function jpegSize(b: Uint8Array): SniffedPageImage {
  let orientation = 1
  let i = 2
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) break
    const marker = b[i + 1]
    if (marker === 0xff) {
      i += 1
      continue
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2
      continue
    }
    if (marker === 0xd9 || marker === 0xda) break
    const length = u16be(b, i + 2)
    if (length < 2) break
    if (marker === 0xe1) orientation = exifOrientation(b, i + 4, Math.min(b.length, i + 2 + length)) ?? orientation
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrame) {
      if (i + 8 >= b.length) break
      return size(JPEG, u16be(b, i + 7), u16be(b, i + 5), orientation >= 5 && orientation <= 8)
    }
    i += 2 + length
  }
  return { ...JPEG, ...UNKNOWN_SIZE }
}

function exifOrientation(b: Uint8Array, start: number, end: number): number | null {
  if (end - start < 14 || ascii(b, start, 6) !== 'Exif\0\0') return null
  const tiff = start + 6
  const order = ascii(b, tiff, 2)
  if (order !== 'II' && order !== 'MM') return null
  const le = order === 'II'
  const r16 = (i: number) => (le ? u16le(b, i) : u16be(b, i))
  const r32 = (i: number) => (le ? u32le(b, i) : u32be(b, i))
  const ifd = tiff + r32(tiff + 4)
  if (ifd + 2 > end) return null
  const count = r16(ifd)
  for (let n = 0; n < count; n++) {
    const entry = ifd + 2 + n * 12
    if (entry + 12 > end) return null
    if (r16(entry) === 0x0112) return r16(entry + 8)
  }
  return null
}

function isAvifBrand(b: Uint8Array): boolean {
  const boxEnd = Math.min(b.length, u32be(b, 0))
  if (boxEnd < 16) return false
  const brands = [ascii(b, 8, 4)]
  for (let i = 16; i + 4 <= boxEnd; i += 4) brands.push(ascii(b, i, 4))
  return brands.includes('avif') || brands.includes('avis')
}

type Box = { type: string; start: number; end: number }

/** The child boxes between `from` and `to`. Stops at the first box that does not fit. */
function boxes(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = []
  let i = from
  while (i + 8 <= to) {
    let length = u32be(b, i)
    let header = 8
    if (length === 1) {
      if (i + 16 > to || u32be(b, i + 8) !== 0) break
      length = u32be(b, i + 12)
      header = 16
    } else if (length === 0) {
      length = to - i
    }
    if (length < header || i + length > to) break
    out.push({ type: ascii(b, i + 4, 4), start: i + header, end: i + length })
    i += length
  }
  return out
}

/**
 * The primary item's `ispe` (image spatial extents) found through `pitm` and `ipma`, and whether
 * an `irot` turns it a quarter. Null when any part of that chain is missing.
 */
function avifSize(b: Uint8Array): { width: number; height: number; swap: boolean } | null {
  const meta = boxes(b, 0, b.length).find(x => x.type === 'meta')
  if (!meta) return null
  const inMeta = boxes(b, meta.start + 4, meta.end)
  const pitm = inMeta.find(x => x.type === 'pitm')
  const iprp = inMeta.find(x => x.type === 'iprp')
  if (!pitm || !iprp || pitm.end - pitm.start < 6) return null
  const primary = b[pitm.start] === 0 ? u16be(b, pitm.start + 4) : u32be(b, pitm.start + 4)

  const inIprp = boxes(b, iprp.start, iprp.end)
  const ipco = inIprp.find(x => x.type === 'ipco')
  const ipma = inIprp.find(x => x.type === 'ipma')
  if (!ipco || !ipma) return null
  const properties = boxes(b, ipco.start, ipco.end)

  const version = b[ipma.start]
  const wideIndex = (b[ipma.start + 3] & 1) === 1
  let i = ipma.start + 4
  if (i + 4 > ipma.end) return null
  const entries = u32be(b, i)
  i += 4
  for (let e = 0; e < entries; e++) {
    const idBytes = version < 1 ? 2 : 4
    if (i + idBytes + 1 > ipma.end) return null
    const itemId = version < 1 ? u16be(b, i) : u32be(b, i)
    i += idBytes
    const count = b[i]
    i += 1
    const indexes: number[] = []
    for (let a = 0; a < count; a++) {
      if (i + (wideIndex ? 2 : 1) > ipma.end) return null
      indexes.push(wideIndex ? u16be(b, i) & 0x7fff : b[i] & 0x7f)
      i += wideIndex ? 2 : 1
    }
    if (itemId !== primary) continue

    const associated = indexes.map(n => properties[n - 1]).filter((p): p is Box => !!p)
    const ispe = associated.find(p => p.type === 'ispe')
    if (!ispe || ispe.end - ispe.start < 12) return null
    const irot = associated.find(p => p.type === 'irot')
    const angle = irot && irot.end > irot.start ? b[irot.start] & 3 : 0
    return { width: u32be(b, ispe.start + 4), height: u32be(b, ispe.start + 8), swap: angle === 1 || angle === 3 }
  }
  return null
}

/** 'page-images/abc.jpg' to '/media/abc.jpg', the src the editor stores. */
export function mediaSrc(key: string): string {
  return `/media/${key.slice(PAGE_IMAGE_PREFIX.length)}`
}

/** The blob key for the segments after /media/, or null when they cannot name an upload. */
export function mediaKey(segments: readonly string[]): string | null {
  if (segments.length !== 1 || !MEDIA_NAME_RE.test(segments[0])) return null
  return `${PAGE_IMAGE_PREFIX}${segments[0]}`
}

function blobToken(): string | null {
  return process.env.BLOB_READ_WRITE_TOKEN?.trim() || null
}

/** The store's access, the same setting as the recap screenshots because it is the same store. */
function blobAccess(): 'private' | 'public' {
  return process.env.RECAP_BLOB_ACCESS === 'public' ? 'public' : 'private'
}

export function pageImageStorageReady(): boolean {
  return blobToken() !== null
}

export type PageImageUploadResult = { ok: true; image: PageImageInfo } | { ok: false; status: number; error: string }

/**
 * Why a sniffed file cannot be uploaded, or null when it can. PNG, GIF and WebP headers always
 * carry the size, so a missing one means a damaged or crafted file. JPEG and AVIF may go unread.
 */
export function pageImageProblem(image: SniffedPageImage): { status: number; error: string } | null {
  const { width, height } = image
  if ((width === null || height === null) && (image.ext === 'png' || image.ext === 'gif' || image.ext === 'webp')) {
    return { status: 422, error: 'That picture looks damaged: its size cannot be read. Save it again and retry.' }
  }
  if (width === null || height === null) return null
  if (width > PAGE_IMAGE_MAX_SIDE || height > PAGE_IMAGE_MAX_SIDE || width * height > PAGE_IMAGE_MAX_PIXELS) {
    return { status: 422, error: `That picture is too big. Keep it under ${PAGE_IMAGE_MAX_SIDE.toLocaleString('en-US')} pixels a side and 40 megapixels in all.` }
  }
  return null
}

/** A request body read in full, or null as soon as it passes `max` bytes, so a body with no length cannot grow without limit. */
export async function readBodyCapped(body: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!body) return new Uint8Array(0)
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.byteLength
  }
  return out
}

/** Stores a picture the editor uploaded. The caller has checked the session. */
export async function uploadPageImage(bytes: Uint8Array): Promise<PageImageUploadResult> {
  const token = blobToken()
  if (!token) return { ok: false, status: 503, error: STORAGE_OFF }
  if (bytes.byteLength === 0) return { ok: false, status: 400, error: 'That file is empty.' }
  if (bytes.byteLength > PAGE_IMAGE_MAX_BYTES) return { ok: false, status: 413, error: 'Pictures can be up to 4 MB. Save it smaller and try again.' }
  const image = sniffPageImage(bytes)
  if (!image) return { ok: false, status: 415, error: 'Upload a JPEG, PNG, WebP, AVIF or GIF picture.' }
  const problem = pageImageProblem(image)
  if (problem) return { ok: false, ...problem }

  const key = `${PAGE_IMAGE_PREFIX}${crypto.randomBytes(12).toString('base64url')}.${image.ext}`
  try {
    await put(key, Buffer.from(bytes), {
      access: blobAccess(),
      token,
      contentType: image.contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
      cacheControlMaxAge: 31_536_000,
    })
  } catch (err) {
    console.warn('[page-images] storing a picture failed', err instanceof Error ? err.message : 'unknown error')
    return { ok: false, status: 502, error: 'The picture did not upload. Please try again.' }
  }

  try {
    const row = await prisma.pageImage.create({
      data: { key, contentType: image.contentType, size: bytes.byteLength, width: image.width, height: image.height },
    })
    return { ok: true, image: toInfo(row) }
  } catch (err) {
    console.error('[page-images] recording a picture failed', err instanceof Error ? err.message : 'unknown error')
    try {
      await del(key, { token })
    } catch {
      console.warn('[page-images] an unrecorded picture was left in storage', key)
    }
    return { ok: false, status: 500, error: 'The picture did not save. If this keeps happening, prisma/page-content.sql may not have been run yet.' }
  }
}

function toInfo(row: { key: string; width: number | null; height: number | null; createdAt: Date }): PageImageInfo {
  return { src: mediaSrc(row.key), width: row.width, height: row.height, uploadedAt: row.createdAt.toISOString() }
}

/** Uploads newest first, then the pictures already in /public. A database failure leaves just the second. */
export async function listPageImages(): Promise<PageImageInfo[]> {
  try {
    const rows = await prisma.pageImage.findMany({ orderBy: { createdAt: 'desc' }, take: 500, select: { key: true, width: true, height: true, createdAt: true } })
    return [...rows.map(toInfo), ...PUBLIC_PAGE_IMAGES]
  } catch (err) {
    console.error('[page-images] listing uploads failed', err instanceof Error ? err.message : 'unknown error')
    return [...PUBLIC_PAGE_IMAGES]
  }
}

/** The stored file for a key with a PageImage row, or null for anything else. The type comes from the row. */
export async function readPageImage(key: string): Promise<{ body: ReadableStream<Uint8Array>; contentType: string; size: number } | null> {
  const token = blobToken()
  if (!token) return null
  const row = await prisma.pageImage.findUnique({ where: { key }, select: { contentType: true } })
  if (!row) return null
  const result = await get(key, { access: blobAccess(), token })
  if (!result || result.statusCode !== 200) return null
  return { body: result.stream, contentType: row.contentType, size: result.blob.size }
}
