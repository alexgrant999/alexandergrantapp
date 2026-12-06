import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import type { LookupAddress } from 'node:dns'
import { Readable } from 'node:stream'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import {
  decodeHtml,
  isHtmlContentType,
  isPublicAddress,
  MAX_BYTES,
  pickTarget,
  pinnedLookup,
  readCapped,
  safeFetch,
  SafeFetchError,
} from '@/lib/services/safe-fetch'
import { isAllowedUrlShape, normaliseSiteUrl } from '@/lib/validators/site-report'

describe('isPublicAddress', () => {
  const allowed = [
    '93.184.216.34',
    '8.8.8.8',
    '1.1.1.1',
    '11.0.0.1',
    '100.63.255.255', // just below carrier-grade NAT
    '100.128.0.1', // just above it
    '169.255.0.1',
    '172.15.255.255',
    '172.32.0.1',
    '192.169.0.1',
    '2606:4700:4700::1111',
    '2a00:1450:4001:82a::200e',
    '::ffff:8.8.8.8',
    '::ffff:808:808',
    '64:ff9b::808:808', // NAT64 of 8.8.8.8
  ]
  const refused = [
    '127.0.0.1',
    '127.255.255.254',
    '0.0.0.0',
    '0.1.2.3',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254', // cloud metadata
    '169.254.0.1',
    '100.64.0.1',
    '100.100.100.200', // Alibaba metadata
    '192.0.0.192', // Oracle metadata
    '168.63.129.16', // Azure host
    '192.0.2.1',
    '198.18.0.1',
    '198.51.100.7',
    '203.0.113.9',
    '224.0.0.1',
    '239.255.255.250',
    '240.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    'fe80::1',
    'fe80::1%eth0',
    'fec0::1',
    'fc00::1',
    'fd00:ec2::254', // AWS metadata over IPv6
    'ff02::1',
    '100::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:169.254.169.254',
    '::ffff:a9fe:a9fe',
    '::ffff:10.0.0.1',
    '::ffff:0:7f00:1',
    '::127.0.0.1',
    '64:ff9b::7f00:1',
    '64:ff9b::a9fe:a9fe',
    '2001::1', // Teredo
    '2001:db8::1',
    '2002:7f00:1::1', // 6to4
    '3fff::1',
    'not an ip',
    '',
    '1.2.3',
    '256.1.1.1',
  ]
  for (const address of allowed) test(`allows ${address}`, () => assert.equal(isPublicAddress(address), true))
  for (const address of refused) test(`refuses ${address || '(empty)'}`, () => assert.equal(isPublicAddress(address), false))
})

describe('isAllowedUrlShape', () => {
  const allowed = [
    'https://example.com/',
    'http://example.com/path?q=1',
    'https://shop.example.co.uk/',
    'https://example.com:443/',
    'http://example.com:80/',
    'https://example.com./',
    'https://93.184.216.34/',
    'https://[2606:4700:4700::1111]/',
  ]
  const refused = [
    'ftp://example.com/',
    'file:///etc/passwd',
    'gopher://example.com/',
    'javascript:alert(1)',
    'https://example.com:8443/',
    'http://example.com:443/',
    'http://example.com:22/',
    'https://user:pass@example.com/',
    'https://user@example.com/',
    'https://localhost/',
    'https://LOCALHOST/',
    'https://foo.localhost/',
    'https://printer.local/',
    'https://metadata.google.internal/',
    'https://router.home.arpa/',
    'https://intranet/',
  ]
  for (const url of allowed) test(`allows ${url}`, () => assert.equal(isAllowedUrlShape(new URL(url)), true))
  for (const url of refused) test(`refuses ${url}`, () => assert.equal(isAllowedUrlShape(new URL(url)), false))
})

describe('odd ways of writing a private address', () => {
  // The URL parser turns these into dotted IPv4, which isPublicAddress then refuses.
  const cases: [string, string][] = [
    ['http://2130706433/', 'http://127.0.0.1/'],
    ['http://0x7f.1/', 'http://127.0.0.1/'],
    ['http://127.1/', 'http://127.0.0.1/'],
    ['http://0177.0.0.1/', 'http://127.0.0.1/'],
    ['http://169.254.43518/', 'http://169.254.169.254/'],
  ]
  for (const [raw, canonical] of cases) {
    test(`${raw} is read as ${canonical} and refused`, () => {
      assert.equal(normaliseSiteUrl(raw), canonical)
      assert.equal(isPublicAddress(new URL(canonical).hostname), false)
    })
  }
})

describe('safeFetch refuses before connecting', () => {
  // Each of these fails on the URL or on an IP literal, so no DNS lookup or connection is made.
  const urls = [
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.5/',
    'https://localhost/',
    'https://example.com:8080/',
    'ftp://example.com/',
    'not a url',
  ]
  for (const url of urls) {
    test(url, async () => {
      await assert.rejects(safeFetch(url), (err: unknown) => err instanceof SafeFetchError && err.code === 'blocked')
    })
  }
})

describe('pickTarget', () => {
  test('refuses a name that answers with any private address', () => {
    assert.equal(
      pickTarget([
        { address: '93.184.216.34', family: 4 },
        { address: '127.0.0.1', family: 4 },
      ]),
      null,
    )
    assert.equal(
      pickTarget([
        { address: '2606:4700:4700::1111', family: 6 },
        { address: '::1', family: 6 },
      ]),
      null,
    )
  })
  test('refuses no answer at all', () => assert.equal(pickTarget([]), null))
  test('prefers IPv4', () => {
    assert.deepEqual(
      pickTarget([
        { address: '2606:4700:4700::1111', family: 6 },
        { address: '1.1.1.1', family: 4 },
      ]),
      { address: '1.1.1.1', family: 4 },
    )
  })
  test('takes IPv6 when that is all there is', () => {
    assert.deepEqual(pickTarget([{ address: '2606:4700:4700::1111', family: 6 }]), { address: '2606:4700:4700::1111', family: 6 })
  })
})

describe('pinnedLookup', () => {
  const lookup = pinnedLookup({ address: '93.184.216.34', family: 4 })

  test('answers a single lookup with the checked address, whatever name is asked', () => {
    lookup('rebound.example.com', { family: 0 }, (err, address, family) => {
      assert.equal(err, null)
      assert.equal(address, '93.184.216.34')
      assert.equal(family, 4)
    })
  })
  test('answers an all: true lookup (Node racing IPv4 and IPv6) with a one item list', () => {
    lookup('rebound.example.com', { all: true }, (err, addresses) => {
      assert.equal(err, null)
      assert.deepEqual(addresses as LookupAddress[], [{ address: '93.184.216.34', family: 4 }])
    })
  })
})

describe('isHtmlContentType', () => {
  const yes = ['text/html', 'text/html; charset=utf-8', 'TEXT/HTML', ' application/xhtml+xml']
  const no = ['', 'application/json', 'text/plain', 'image/png', 'text/htmlx', 'application/pdf', 'text/html-sandboxed']
  for (const type of yes) test(`accepts "${type}"`, () => assert.equal(isHtmlContentType(type), true))
  for (const type of no) test(`refuses "${type}"`, () => assert.equal(isHtmlContentType(type), false))
})

describe('readCapped', () => {
  const body = (chunks: Buffer[], encoding?: string) =>
    Object.assign(Readable.from(chunks), { headers: encoding ? { 'content-encoding': encoding } : {} })

  test('reads a small page whole', async () => {
    assert.deepEqual(await readCapped(body([Buffer.from('<p>hi</p>')])), { body: Buffer.from('<p>hi</p>'), truncated: false })
  })
  test(`stops at ${MAX_BYTES} bytes`, async () => {
    const result = await readCapped(body(Array.from({ length: 30 }, () => Buffer.alloc(100_000, 'a'))))
    assert.equal(result.body.length, MAX_BYTES)
    assert.equal(result.truncated, true)
  })
  test('a gzip bomb is cut off after decompressing to the cap', async () => {
    const bomb = gzipSync(Buffer.alloc(50_000_000))
    assert.ok(bomb.length < 100_000)
    const result = await readCapped(body([bomb], 'gzip'))
    assert.equal(result.body.length, MAX_BYTES)
    assert.equal(result.truncated, true)
  })
  test('gzip and brotli pages are decoded', async () => {
    assert.equal((await readCapped(body([gzipSync('<p>gzip</p>')], 'gzip'))).body.toString(), '<p>gzip</p>')
    assert.equal((await readCapped(body([brotliCompressSync('<p>br</p>')], 'br'))).body.toString(), '<p>br</p>')
  })
  test('an encoding it did not ask for is refused', async () => {
    await assert.rejects(readCapped(body([Buffer.from('x')], 'zstd')), (err: unknown) => err instanceof SafeFetchError && err.code === 'unreachable')
  })
  test('corrupt gzip fails rather than hangs', async () => {
    await assert.rejects(readCapped(body([Buffer.from('not gzip at all')], 'gzip')))
  })
})

describe('decodeHtml', () => {
  test('UTF-8 by default', () => {
    assert.equal(decodeHtml(Buffer.from('<p>café</p>'), 'text/html'), '<p>café</p>')
  })
  test('the charset in the header', () => {
    assert.equal(decodeHtml(Buffer.from([0x63, 0x61, 0x66, 0xe9]), 'text/html; charset=windows-1252'), 'café')
  })
  test('the charset in a meta tag', () => {
    const body = Buffer.concat([Buffer.from('<meta charset="iso-8859-1"><p>caf'), Buffer.from([0xe9])])
    assert.equal(decodeHtml(body, 'text/html'), '<meta charset="iso-8859-1"><p>café')
  })
  test('an unknown charset falls back to UTF-8', () => {
    assert.equal(decodeHtml(Buffer.from('ok'), 'text/html; charset=nonsense-9'), 'ok')
  })
})
