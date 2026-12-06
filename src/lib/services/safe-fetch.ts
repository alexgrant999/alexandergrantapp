import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net, { type LookupFunction } from 'node:net'
import { pipeline, type Readable } from 'node:stream'
import zlib from 'node:zlib'
import { isAllowedUrlShape } from '@/lib/validators/site-report'

/**
 * Fetches one public web page for the site report without letting a visitor point the server
 * at anything private. Every hop is checked: the URL's shape, then every address its name
 * resolves to. The connection is then pinned to the checked address through the request's
 * `lookup`, so a DNS answer that changes between the check and the connect (rebinding) is
 * never used. Redirects are followed by hand and each one goes through the same checks.
 *
 * Server only.
 */

export const FETCH_TIMEOUT_MS = 8_000
export const MAX_BYTES = 1_000_000
export const MAX_REDIRECTS = 3
// Says plainly what is reading the page and where it comes from. Some hosts hang up on a name that only pretends to be a browser.
const USER_AGENT = 'AlexanderGrantSiteReport/1.0 (+https://alexandergrant.app/site-report)'

export type SafeFetchErrorCode = 'blocked' | 'unreachable' | 'refused' | 'timeout' | 'too_many_redirects' | 'http_error' | 'not_html'

export class SafeFetchError extends Error {
  constructor(
    readonly code: SafeFetchErrorCode,
    readonly status?: number,
  ) {
    super(code)
  }
}

export type FetchedPage = {
  /** The final URL, after redirects. */
  url: string
  host: string
  status: number
  html: string
  /** Bytes of HTML read, after decompression. */
  bytes: number
  contentLength: number | null
  /** The page was longer than MAX_BYTES and only the start was read. */
  truncated: boolean
  /** Each address redirected to, in order. */
  redirects: string[]
  /** Request sent to response headers received, for the final hop. */
  responseMs: number
  totalMs: number
  contentEncoding: string | null
  hsts: boolean
  cacheControl: string | null
}

type Prefix = [bytes: number[], bits: number]

function ipv4Bytes(address: string): number[] | null {
  if (!net.isIPv4(address)) return null
  return address.split('.').map(Number)
}

function ipv6Bytes(address: string): number[] | null {
  if (!net.isIPv6(address)) return null
  const groupsOf = (part: string): number[] =>
    part === ''
      ? []
      : part.split(':').flatMap(group => {
          if (!group.includes('.')) return [parseInt(group, 16)]
          const [a, b, c, d] = ipv4Bytes(group) ?? [0, 0, 0, 0]
          return [(a << 8) | b, (c << 8) | d]
        })
  const [left, right] = address.split('::')
  const head = groupsOf(left)
  const tail = right === undefined ? [] : groupsOf(right)
  const groups = right === undefined ? head : [...head, ...new Array<number>(8 - head.length - tail.length).fill(0), ...tail]
  if (groups.length !== 8) return null
  return groups.flatMap(group => [group >> 8, group & 0xff])
}

function prefix(address: string, bits: number): Prefix {
  const bytes = ipv4Bytes(address) ?? ipv6Bytes(address)
  if (!bytes) throw new Error(`bad prefix ${address}`)
  return [bytes, bits]
}

function inPrefix(bytes: number[], [base, bits]: Prefix): boolean {
  for (let i = 0; i < bits; i += 8) {
    const take = Math.min(8, bits - i)
    const mask = (0xff << (8 - take)) & 0xff
    if ((bytes[i / 8] & mask) !== (base[i / 8] & mask)) return false
  }
  return true
}

const BLOCKED_V4: Prefix[] = [
  prefix('0.0.0.0', 8), // "this network"
  prefix('10.0.0.0', 8),
  prefix('100.64.0.0', 10), // carrier-grade NAT, and Alibaba's metadata address
  prefix('127.0.0.0', 8),
  prefix('169.254.0.0', 16), // link-local, including the cloud metadata address 169.254.169.254
  prefix('172.16.0.0', 12),
  prefix('192.0.0.0', 24), // protocol assignments, including Oracle's metadata address
  prefix('192.0.2.0', 24),
  prefix('192.88.99.0', 24),
  prefix('192.168.0.0', 16),
  prefix('198.18.0.0', 15),
  prefix('198.51.100.0', 24),
  prefix('203.0.113.0', 24),
  prefix('224.0.0.0', 4), // multicast
  prefix('240.0.0.0', 4), // reserved, and broadcast
  prefix('168.63.129.16', 32), // Azure's host address: public range, reachable only from inside Azure
]

const V6_GLOBAL_UNICAST = prefix('2000::', 3)
const V6_MAPPED_V4 = prefix('::ffff:0:0', 96)
const V6_NAT64 = prefix('64:ff9b::', 96)
// Special ranges inside 2000::/3. Loopback, link-local, unique-local (including AWS's fd00:ec2::254), multicast and the rest sit outside it.
const BLOCKED_V6: Prefix[] = [
  prefix('2001::', 23), // protocol assignments, including Teredo
  prefix('2001:db8::', 32),
  prefix('2002::', 16), // 6to4, which wraps an IPv4 address
  prefix('3fff::', 20),
]

/** Whether an address is somewhere on the public internet. An IPv4 address wrapped in IPv6 is judged as the IPv4 address. Unparseable is not public. */
export function isPublicAddress(address: string): boolean {
  const v4 = ipv4Bytes(address)
  if (v4) return !BLOCKED_V4.some(p => inPrefix(v4, p))
  // A zone id only ever appears on a link-local address.
  if (address.includes('%')) return false
  const v6 = ipv6Bytes(address)
  if (!v6) return false
  if (inPrefix(v6, V6_MAPPED_V4) || inPrefix(v6, V6_NAT64)) return !BLOCKED_V4.some(p => inPrefix(v6.slice(12), p))
  return inPrefix(v6, V6_GLOBAL_UNICAST) && !BLOCKED_V6.some(p => inPrefix(v6, p))
}

export type Target = { address: string; family: 4 | 6 }

/**
 * Picks the address to connect to from every address the name resolved to. Refuses if any is
 * not public, since a name that answers with a mix is not one to trust. Prefers IPv4, which
 * every host this runs on can reach.
 */
export function pickTarget(records: { address: string; family: number }[]): Target | null {
  if (records.length === 0 || records.some(r => !isPublicAddress(r.address))) return null
  const chosen = records.find(r => r.family === 4) ?? records[0]
  return { address: chosen.address, family: chosen.family === 6 ? 6 : 4 }
}

/** A lookup that always answers with the address already checked. Node asks with `all: true` when it races IPv4 and IPv6. */
export function pinnedLookup(target: Target): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) callback(null, [{ address: target.address, family: target.family }])
    else callback(null, target.address, target.family)
  }
}

function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason)
    const onAbort = () => reject(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      value => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      error => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
  })
}

async function resolveTarget(url: URL, signal: AbortSignal): Promise<Target> {
  if (!isAllowedUrlShape(url)) throw new SafeFetchError('blocked')
  const host = url.hostname.startsWith('[') ? url.hostname.slice(1, -1) : url.hostname
  const family = net.isIP(host)
  if (family) {
    if (!isPublicAddress(host)) throw new SafeFetchError('blocked')
    return { address: host, family: family === 6 ? 6 : 4 }
  }
  let records: dns.LookupAddress[]
  try {
    records = await untilAborted(dns.promises.lookup(host, { all: true }), signal)
  } catch (err) {
    if (signal.aborted) throw err
    throw new SafeFetchError('unreachable')
  }
  const target = pickTarget(records)
  if (!target) throw new SafeFetchError('blocked')
  return target
}

function send(url: URL, target: Target, signal: AbortSignal): Promise<http.IncomingMessage> {
  const transport = url.protocol === 'https:' ? https : http
  return new Promise((resolve, reject) => {
    const request = transport.request(
      url,
      {
        method: 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'Accept-Encoding': 'gzip, deflate, br',
          'Accept-Language': 'en',
        },
        lookup: pinnedLookup(target),
        // A fresh socket per hop, so no connection made for one checked address is reused for another.
        agent: false,
        signal,
      },
      resolve,
    )
    request.on('error', reject)
    request.end()
  })
}

function header(response: { headers: http.IncomingHttpHeaders }, name: string): string | null {
  const value = response.headers[name]
  return (Array.isArray(value) ? value[0] : value)?.trim() || null
}

/** Reads at most MAX_BYTES of the decoded body, so neither a huge page nor a compression bomb gets further. */
export async function readCapped(response: Readable & { headers: http.IncomingHttpHeaders }): Promise<{ body: Buffer; truncated: boolean }> {
  const encoding = (header(response, 'content-encoding') ?? 'identity').toLowerCase()
  const decoder =
    encoding === 'gzip' || encoding === 'x-gzip'
      ? zlib.createGunzip()
      : encoding === 'deflate'
        ? zlib.createInflate()
        : encoding === 'br'
          ? zlib.createBrotliDecompress()
          : null
  if (!decoder && encoding !== 'identity') {
    response.destroy()
    throw new SafeFetchError('unreachable')
  }
  // pipeline, not pipe: a timeout destroys the response, and the decoder has to fail with it rather than wait forever.
  const stream: NodeJS.ReadableStream = decoder ? pipeline(response, decoder, () => {}) : response

  const chunks: Buffer[] = []
  let size = 0
  let truncated = false
  try {
    for await (const chunk of stream) {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
      if (size + buffer.length > MAX_BYTES) {
        chunks.push(buffer.subarray(0, MAX_BYTES - size))
        size = MAX_BYTES
        truncated = true
        break
      }
      chunks.push(buffer)
      size += buffer.length
    }
  } finally {
    response.destroy()
  }
  return { body: Buffer.concat(chunks), truncated }
}

/** The charset from the header, else from a meta tag near the top, else UTF-8. */
export function decodeHtml(body: Buffer, contentType: string): string {
  const declared =
    /charset\s*=\s*["']?([\w-]{1,40})/i.exec(contentType)?.[1] ??
    /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]{1,40})/i.exec(body.subarray(0, 4096).toString('latin1'))?.[1] ??
    'utf-8'
  try {
    return new TextDecoder(declared).decode(body)
  } catch {
    return new TextDecoder('utf-8').decode(body)
  }
}

export function isHtmlContentType(contentType: string): boolean {
  return /^\s*(text\/html|application\/xhtml\+xml)\s*(;|$)/i.test(contentType)
}

/**
 * GETs a page that `isAllowedUrlShape` already accepted. Throws SafeFetchError for every
 * failure, with one code ('blocked') for anything private, so the error never tells a visitor
 * what is inside the network.
 */
export async function safeFetch(rawUrl: string): Promise<FetchedPage> {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS)
  const started = Date.now()
  const redirects: string[] = []
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new SafeFetchError('blocked')
  }

  try {
    for (let hop = 0; ; hop++) {
      const target = await resolveTarget(url, signal)
      const sentAt = Date.now()
      const response = await send(url, target, signal)
      const status = response.statusCode ?? 0
      const location = header(response, 'location')

      if (status >= 300 && status < 400 && location) {
        response.destroy()
        if (hop >= MAX_REDIRECTS) throw new SafeFetchError('too_many_redirects')
        try {
          url = new URL(location, url)
        } catch {
          throw new SafeFetchError('unreachable')
        }
        url.hash = ''
        redirects.push(url.toString())
        continue
      }

      const responseMs = Date.now() - sentAt
      if (status < 200 || status >= 300) {
        response.destroy()
        throw new SafeFetchError('http_error', status)
      }
      const contentType = header(response, 'content-type') ?? ''
      if (!isHtmlContentType(contentType)) {
        response.destroy()
        throw new SafeFetchError('not_html')
      }

      const { body, truncated } = await readCapped(response)
      const contentLength = Number(header(response, 'content-length'))
      return {
        url: url.toString(),
        host: url.host,
        status,
        html: decodeHtml(body, contentType),
        bytes: body.length,
        contentLength: Number.isFinite(contentLength) && contentLength > 0 ? contentLength : null,
        truncated,
        redirects,
        responseMs,
        totalMs: Date.now() - started,
        contentEncoding: header(response, 'content-encoding'),
        hsts: url.protocol === 'https:' && header(response, 'strict-transport-security') !== null,
        cacheControl: header(response, 'cache-control'),
      }
    }
  } catch (err) {
    if (err instanceof SafeFetchError) throw err
    if (signal.aborted) throw new SafeFetchError('timeout')
    // The site was found and then hung up, which is how some hosts turn away automated readers.
    const code = err instanceof Error && 'code' in err ? err.code : undefined
    throw new SafeFetchError(code === 'ECONNRESET' ? 'refused' : 'unreachable')
  }
}
