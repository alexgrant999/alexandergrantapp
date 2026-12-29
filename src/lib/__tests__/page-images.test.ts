import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { LANDING_PAGES } from '@/components/landing/registry'
import { mediaKey, mediaSrc, PAGE_IMAGE_MAX_PIXELS, pageImageProblem, PUBLIC_PAGE_IMAGES, readBodyCapped, sniffPageImage, type SniffedPageImage } from '@/lib/services/page-images'
import { isSitePicturePath, MEDIA_NAME_RE, PUBLIC_PICTURES } from '@/lib/validators/page-content'

const bytes = (...parts: (number[] | string)[]) => new Uint8Array(parts.flatMap(p => (typeof p === 'string' ? Array.from(p, ch => ch.charCodeAt(0)) : p)))
const u16be = (n: number) => [(n >> 8) & 0xff, n & 0xff]
const u16le = (n: number) => [n & 0xff, (n >> 8) & 0xff]
const u32be = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
const u24le = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff]

function png(width: number, height: number) {
  return bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a], u32be(13), 'IHDR', u32be(width), u32be(height), [8, 6, 0, 0, 0])
}

function exif(orientation: number, order: 'II' | 'MM') {
  const r16 = order === 'II' ? u16le : u16be
  const r32 = (n: number) => (order === 'II' ? [...u32be(n)].reverse() : u32be(n))
  const tiff = [...bytes(order), ...r16(42), ...r32(8), ...r16(1), ...r16(0x0112), ...r16(3), ...r32(1), ...r16(orientation), 0, 0, ...r32(0)]
  const body = [...bytes('Exif\0\0'), ...tiff]
  return [0xff, 0xe1, ...u16be(body.length + 2), ...body]
}

function jpeg(width: number, height: number, orientation?: { value: number; order: 'II' | 'MM' }) {
  const app0 = [0xff, 0xe0, ...u16be(16), ...bytes('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]
  const sof = [0xff, 0xc0, ...u16be(17), 8, ...u16be(height), ...u16be(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]
  return bytes([0xff, 0xd8], app0, orientation ? exif(orientation.value, orientation.order) : [], sof, [0xff, 0xda, 0, 2])
}

function gif(width: number, height: number) {
  return bytes('GIF89a', u16le(width), u16le(height), [0xf7, 0, 0])
}

function webpVp8x(width: number, height: number) {
  return bytes('RIFF', u32be(0), 'WEBPVP8X', [10, 0, 0, 0], [0x10, 0, 0, 0], u24le(width - 1), u24le(height - 1))
}

function webpVp8l(width: number, height: number) {
  const v = (width - 1) | ((height - 1) << 14)
  return bytes('RIFF', u32be(0), 'WEBPVP8L', [0, 0, 0, 0], [0x2f, v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff], [0, 0, 0, 0, 0])
}

function webpVp8(width: number, height: number) {
  return bytes('RIFF', u32be(0), 'WEBPVP8 ', [0, 0, 0, 0], [0, 0, 0], [0x9d, 0x01, 0x2a], u16le(width), u16le(height))
}

function box(type: string, ...content: number[][]) {
  const body = content.flat()
  return [...u32be(body.length + 8), ...bytes(type), ...body]
}

/** An AVIF with a 64x64 thumbnail item listed first, so only pitm and ipma find the real size. */
function avif(width: number, height: number, opts: { major?: string; compat?: string[]; angle?: number } = {}) {
  const ftyp = box('ftyp', [...bytes(opts.major ?? 'avif')], u32be(0), [...bytes((opts.compat ?? ['mif1', 'miaf']).join(''))])
  const ispe = (w: number, h: number) => box('ispe', [0, 0, 0, 0], u32be(w), u32be(h))
  const properties = [ispe(64, 64), ispe(width, height), ...(opts.angle === undefined ? [] : [box('irot', [opts.angle])])]
  const primaryAssociations = opts.angle === undefined ? [0x82] : [0x82, 0x03]
  const ipma = box('ipma', [0, 0, 0, 0], u32be(2), u16be(2), [1, 0x81], u16be(1), [primaryAssociations.length, ...primaryAssociations])
  const meta = box('meta', [0, 0, 0, 0], box('hdlr', [0, 0, 0, 0], u32be(0), [...bytes('pict')], new Array(13).fill(0)), box('pitm', [0, 0, 0, 0], u16be(1)), box('iprp', box('ipco', ...properties), ipma))
  return new Uint8Array([...ftyp, ...meta, ...box('mdat', [1, 2, 3])])
}

describe('sniffPageImage', () => {
  test('PNG', () => assert.deepEqual(sniffPageImage(png(1440, 900)), { contentType: 'image/png', ext: 'png', width: 1440, height: 900 }))
  test('JPEG', () => assert.deepEqual(sniffPageImage(jpeg(640, 1136)), { contentType: 'image/jpeg', ext: 'jpg', width: 640, height: 1136 }))

  test('JPEG turned by its Exif orientation swaps width and height', () => {
    assert.deepEqual(sniffPageImage(jpeg(4032, 3024, { value: 6, order: 'II' })), { contentType: 'image/jpeg', ext: 'jpg', width: 3024, height: 4032 })
    assert.deepEqual(sniffPageImage(jpeg(4032, 3024, { value: 8, order: 'MM' })), { contentType: 'image/jpeg', ext: 'jpg', width: 3024, height: 4032 })
    assert.deepEqual(sniffPageImage(jpeg(4032, 3024, { value: 3, order: 'MM' })), { contentType: 'image/jpeg', ext: 'jpg', width: 4032, height: 3024 })
  })

  test('GIF', () => assert.deepEqual(sniffPageImage(gif(320, 200)), { contentType: 'image/gif', ext: 'gif', width: 320, height: 200 }))

  test('WebP, all three kinds', () => {
    assert.deepEqual(sniffPageImage(webpVp8x(1920, 1080)), { contentType: 'image/webp', ext: 'webp', width: 1920, height: 1080 })
    assert.deepEqual(sniffPageImage(webpVp8l(400, 300)), { contentType: 'image/webp', ext: 'webp', width: 400, height: 300 })
    assert.deepEqual(sniffPageImage(webpVp8(800, 600)), { contentType: 'image/webp', ext: 'webp', width: 800, height: 600 })
  })

  test('AVIF: the primary item size, turned by irot', () => {
    assert.deepEqual(sniffPageImage(avif(1200, 800)), { contentType: 'image/avif', ext: 'avif', width: 1200, height: 800 })
    assert.deepEqual(sniffPageImage(avif(1200, 800, { angle: 1 })), { contentType: 'image/avif', ext: 'avif', width: 800, height: 1200 })
    assert.deepEqual(sniffPageImage(avif(1200, 800, { angle: 2 })), { contentType: 'image/avif', ext: 'avif', width: 1200, height: 800 })
    assert.deepEqual(sniffPageImage(avif(1200, 800, { major: 'mif1', compat: ['avif'] })), { contentType: 'image/avif', ext: 'avif', width: 1200, height: 800 })
  })

  test('AVIF with no readable size is still an AVIF', () => {
    const header = new Uint8Array(box('ftyp', [...bytes('avif')], u32be(0), [...bytes('mif1')]))
    assert.deepEqual(sniffPageImage(header), { contentType: 'image/avif', ext: 'avif', width: null, height: null })
  })

  test('a known type with a cut off header keeps its type and loses its size', () => {
    assert.deepEqual(sniffPageImage(bytes([0xff, 0xd8, 0xff, 0xe0])), { contentType: 'image/jpeg', ext: 'jpg', width: null, height: null })
    assert.deepEqual(sniffPageImage(bytes('GIF89a', [1])), { contentType: 'image/gif', ext: 'gif', width: null, height: null })
    assert.deepEqual(sniffPageImage(png(0, 10)), { contentType: 'image/png', ext: 'png', width: null, height: null })
  })

  test('refuses anything else, whatever it is called', () => {
    const refused = [
      bytes('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      bytes('<?xml version="1.0"?><svg/>'),
      bytes('<!doctype html><html><script>alert(1)</script>'),
      bytes('%PDF-1.7\n'),
      bytes('GIF90a', [1, 0, 1, 0]),
      new Uint8Array(box('ftyp', [...bytes('heic')], u32be(0), [...bytes('mif1heic')])),
      bytes('RIFF', u32be(0), 'WAVEfmt '),
      new Uint8Array(0),
      bytes([0xff, 0xd8]),
    ]
    for (const file of refused) assert.equal(sniffPageImage(file), null)
  })

  test('the files in /public/videos are read correctly', () => {
    const file = readFileSync(path.join(process.cwd(), 'public/videos/playday.jpg'))
    assert.deepEqual(sniffPageImage(new Uint8Array(file)), { contentType: 'image/jpeg', ext: 'jpg', width: 1280, height: 800 })
  })
})

describe('media keys and srcs', () => {
  test('a generated name fits the pattern, and its src passes the picture rule', () => {
    for (let i = 0; i < 50; i++) {
      const name = `${crypto.randomBytes(12).toString('base64url')}.webp`
      assert.ok(MEDIA_NAME_RE.test(name), name)
      const key = mediaKey([name])
      assert.equal(key, `page-images/${name}`)
      assert.equal(mediaSrc(key!), `/media/${name}`)
      assert.ok(isSitePicturePath(mediaSrc(key!)))
    }
  })

  test('mediaKey refuses anything that is not one upload name', () => {
    for (const segments of [[], ['a', 'abcdefgh12345678.jpg'], ['..', 'abcdefgh12345678.jpg'], ['abcdefgh12345678.svg'], ['abcdefgh12345678.JPG'], ['short.jpg'], ['abcdefgh12345678.jpg.html'], ['abcdefgh 2345678.jpg'], ['page-images'], ['%2e%2e']]) {
      assert.equal(mediaKey(segments), null, JSON.stringify(segments))
    }
  })
})

describe('PUBLIC_PAGE_IMAGES', () => {
  test('is the same list the validator accepts, so the editor offers only what publishing allows', () => {
    assert.deepEqual(PUBLIC_PAGE_IMAGES.map(({ src, width, height }) => ({ src, width, height })), PUBLIC_PICTURES)
  })

  test('matches the jpgs in public/videos plus the photo of Alex, sizes included', () => {
    const dir = path.join(process.cwd(), 'public/videos')
    const files = readdirSync(dir).filter(f => f.endsWith('.jpg')).sort()
    assert.deepEqual(PUBLIC_PAGE_IMAGES.map(i => i.src).sort(), ['/images/home/alex.jpg', ...files.map(f => `/videos/${f}`)])
    for (const image of PUBLIC_PAGE_IMAGES) {
      const sniffed = sniffPageImage(new Uint8Array(readFileSync(path.join(process.cwd(), 'public', image.src))))
      assert.equal(sniffed?.width, image.width, image.src)
      assert.equal(sniffed?.height, image.height, image.src)
      assert.ok(isSitePicturePath(image.src))
    }
  })

  test('includes every picture a landing page uses', () => {
    const offered = new Set(PUBLIC_PAGE_IMAGES.map(i => i.src))
    const used = LANDING_PAGES.flatMap(p => [...p.proofs.map(x => x.shot?.image), ...[...p.before, ...p.after].map(s => s.image?.image)]).filter((src): src is string => !!src)
    for (const src of used) assert.ok(offered.has(src), src)
  })
})

describe('pageImageProblem', () => {
  const of = (ext: SniffedPageImage['ext'], width: number | null, height: number | null): SniffedPageImage => ({ contentType: `image/${ext === 'jpg' ? 'jpeg' : ext}` as SniffedPageImage['contentType'], ext, width, height })

  test('PNG, GIF and WebP must have a readable size', () => {
    for (const ext of ['png', 'gif', 'webp'] as const) {
      assert.equal(pageImageProblem(of(ext, null, null))?.status, 422, ext)
      assert.equal(pageImageProblem(of(ext, 800, 600)), null, ext)
    }
    assert.equal(pageImageProblem(sniffPageImage(png(0, 10))!)?.status, 422)
    assert.equal(pageImageProblem(sniffPageImage(bytes('GIF89a', [1]))!)?.status, 422)
  })

  test('JPEG and AVIF may go without one', () => {
    assert.equal(pageImageProblem(of('jpg', null, null)), null)
    assert.equal(pageImageProblem(of('avif', null, null)), null)
  })

  test('12000 pixels a side and 40 megapixels in all', () => {
    assert.equal(pageImageProblem(of('png', 12_000, 3000)), null)
    assert.equal(pageImageProblem(of('png', 12_001, 10))?.status, 422)
    assert.equal(pageImageProblem(of('jpg', 10, 12_001))?.status, 422)
    assert.equal(pageImageProblem(of('webp', 7000, 5714)), null)
    assert.ok(7000 * 5714 <= PAGE_IMAGE_MAX_PIXELS)
    assert.equal(pageImageProblem(of('jpg', 8000, 6000))?.status, 422)
    assert.equal(pageImageProblem(of('gif', 6325, 6325))?.status, 422)
    assert.equal(pageImageProblem(sniffPageImage(jpeg(8000, 6000, { value: 6, order: 'II' }))!)?.status, 422)
  })
})

describe('readBodyCapped', () => {
  const stream = (chunks: number[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const size of chunks) controller.enqueue(new Uint8Array(size).fill(7))
        controller.close()
      },
    })

  test('joins the chunks of a body within the cap', async () => {
    const out = await readBodyCapped(stream([3, 4, 5]), 12)
    assert.equal(out?.byteLength, 12)
    assert.ok(out?.every(b => b === 7))
    assert.equal((await readBodyCapped(null, 10))?.byteLength, 0)
  })

  test('gives up as soon as the cap is passed, even on an endless body', async () => {
    assert.equal(await readBodyCapped(stream([6, 6, 1]), 12), null)
    let pulled = 0
    let cancelled = false
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1
        controller.enqueue(new Uint8Array(64 * 1024))
      },
      cancel() {
        cancelled = true
      },
    })
    assert.equal(await readBodyCapped(endless, 1024 * 1024), null)
    assert.ok(pulled <= 20, `pulled ${pulled} chunks`)
    assert.ok(cancelled)
  })

  test('a capped body still parses as the multipart form the route expects', async () => {
    const form = new FormData()
    const picture = png(640, 480)
    form.append('file', new Blob([picture], { type: 'image/png' }), 'shot.png')
    const request = new Request('http://localhost/api/page-images', { method: 'POST', body: form })
    const raw = await readBodyCapped(request.body, 64 * 1024)
    assert.ok(raw)
    const parsed = await new Response(raw, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData()
    const file = parsed.get('file')
    assert.ok(file && typeof file !== 'string')
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), picture)
  })
})
