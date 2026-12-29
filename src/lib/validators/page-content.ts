import { z } from 'zod'
import { isSafeHref, parseInline } from '@/components/landing/inline'
import type { InlineNode, LandingContent } from '@/components/landing/types'
import type { PageFieldIssue } from '@/types/page-editor'

/**
 * Landing page content from the page editor. Safe to import on the client, so the editor can
 * show the same issues before it saves; the server always validates again.
 *
 * Two modes. `publish` is strict: every required string is non-empty. `draft` has the same shape
 * and limits but lets a string be empty, so half finished work can be saved. Both trim strings,
 * strip unknown keys, and refuse unsafe links and pictures that are not on this site.
 */

export type PageContentMode = 'draft' | 'publish'

/** The name part of an uploaded picture's src, '/media/<name>'. */
export const MEDIA_NAME_RE = /^[A-Za-z0-9_-]{8,64}\.(?:jpg|png|webp|avif|gif)$/

/** The pictures in /public the editor's library offers. A test checks this list against the files. */
export const PUBLIC_PICTURES: readonly { src: string; width: number; height: number }[] = [
  ...['acuapp', 'adventureline', 'balispirit', 'findyoga', 'iemerge', 'playday', 'sewing-class', 'teddy'].map(name => ({ src: `/videos/${name}.jpg`, width: 1280, height: 800 })),
  { src: '/images/home/alex.jpg', width: 1600, height: 1066 },
]

/** Only what the editor can place: an upload at /media/<name>, or one of PUBLIC_PICTURES. */
export function isSitePicturePath(src: string): boolean {
  if (src.startsWith('/media/')) return MEDIA_NAME_RE.test(src.slice('/media/'.length))
  return PUBLIC_PICTURES.some(p => p.src === src)
}

/** Every link target in parsed rich text, nested ones included. */
export function inlineHrefs(nodes: InlineNode[]): string[] {
  return nodes.flatMap(node => {
    if (node.type === 'text') return []
    const inner = inlineHrefs(node.children)
    return node.type === 'link' ? [node.href, ...inner] : inner
  })
}

// [label](target) as typed, with `\)` escapes in the target.
const LINK_SYNTAX_RE = /(^|[^\\])\[[^\]]*\]\(((?:\\.|[^)\\])*)\)/g

/**
 * The first link target in a rich field that visitors would not get as a link, or undefined.
 * parseInline leaves a link with an unsafe target as plain text, so the typed form is checked
 * too: otherwise `[pricing](javascript:...)` would publish as literal brackets with no warning.
 */
export function unsafeInlineHref(value: string): string | undefined {
  const parsed = inlineHrefs(parseInline(value)).find(href => !isSafeHref(href))
  if (parsed !== undefined) return parsed
  for (const match of value.matchAll(LINK_SYNTAX_RE)) {
    const href = match[2].replace(/\\(.)/g, '$1')
    if (!isSafeHref(href)) return href
  }
  return undefined
}

// Postgres jsonb refuses \u0000, and the rest never come from typing. The bidi embeddings,
// overrides and isolates can make a line read differently from what is stored.
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/

/** The whole page, serialised. Far above any real page, it keeps one save from filling the row. */
export const PAGE_CONTENT_MAX_CHARS = 200_000

const LIST_MAX = 30
const SHORT_LIST_MAX = 12

function shown(href: string): string {
  return href.length > 60 ? `${href.slice(0, 60)}...` : href
}

function buildSchema(mode: PageContentMode) {
  const text = (max: number) => {
    const base = z
      .string()
      .trim()
      .max(max, { error: `Keep this to ${max} characters or fewer.` })
      .refine(v => !CONTROL_RE.test(v), { error: 'This has a hidden control character in it. Retype it.' })
      // A lone half of a surrogate pair, usually a cut emoji. Postgres refuses it.
      .refine(v => v.isWellFormed(), { error: 'This has a broken character in it, often half of an emoji. Retype it.' })
    return mode === 'publish' ? base.refine(v => v.length > 0, { error: 'This cannot be empty.' }) : base
  }
  const plain = text
  const rich = (max: number) =>
    text(max).superRefine((value, ctx) => {
      const bad = unsafeInlineHref(value)
      if (bad !== undefined) ctx.addIssue({ code: 'custom', message: `The link to "${shown(bad)}" is not allowed. Link to a page on this site, or an https://, mailto: or tel: address.` })
    })
  const href = () =>
    text(2048).refine(v => v === '' || isSafeHref(v), { error: 'Link to a page on this site (/page), or an https://, mailto: or tel: address.' })
  const picture = () => text(300).refine(v => v === '' || isSitePicturePath(v), { error: 'Pick a picture from the library.' })
  const rows = <T extends z.ZodType>(item: T, max = LIST_MAX) => z.array(item).max(max, { error: `There can be up to ${max} of these.` })

  const link = z.object({ href: href(), label: plain(200) })
  const shot = z.object({ image: picture(), alt: plain(300) })
  const section = z.object({
    heading: plain(200),
    body: rows(rich(2000)).optional(),
    bullets: rows(rich(1000)).optional(),
    steps: rows(z.tuple([plain(200), rich(2000)])).optional(),
    faq: rows(z.tuple([plain(300), rich(2000)])).optional(),
    more: link.optional(),
    image: shot.optional(),
  })
  const proof = z.object({
    name: plain(120),
    summary: rich(2000),
    sign: z.tuple([plain(40), plain(200)]),
    quote: z.tuple([plain(1000), plain(200)]).optional(),
    link: z.object({ url: href(), site: plain(120) }).optional(),
    shot: shot.optional(),
  })

  return z.object({
    path: z.string(),
    crumb: plain(80),
    title: plain(120),
    description: plain(320),
    h1: plain(200),
    lead: rich(2000),
    before: rows(section),
    proofHeading: plain(200),
    proofs: rows(proof, SHORT_LIST_MAX),
    after: rows(section),
    related: rows(link, SHORT_LIST_MAX),
  })
}

/** For publishing: what visitors see. */
export const landingContentSchema = buildSchema('publish')
/** For saving a draft: the same shape and limits, empty strings allowed. */
export const landingDraftSchema = buildSchema('draft')

export type LandingContentValidation = { ok: true; content: LandingContent } | { ok: false; issues: PageFieldIssue[] }

/**
 * Checks content for the page at `path`. Issue paths use the editor's dot notation
 * ('before.1.body.0', 'proofs.0.sign.1'); '' is the page as a whole.
 */
export function validateLandingContent(input: unknown, mode: PageContentMode, path: string): LandingContentValidation {
  const issues: PageFieldIssue[] = []
  const claimed = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>).path : undefined
  if (claimed !== path) issues.push({ path: 'path', message: 'The page address cannot be changed.' })

  const parsed = (mode === 'publish' ? landingContentSchema : landingDraftSchema).safeParse(input)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (issue.path.length === 1 && issue.path[0] === 'path') continue
      issues.push({ path: issue.path.map(String).join('.'), message: issue.message })
    }
  }
  if (issues.length > 0 || !parsed.success) return { ok: false, issues }

  const content: LandingContent = parsed.data
  if (JSON.stringify(content).length > PAGE_CONTENT_MAX_CHARS) {
    return { ok: false, issues: [{ path: '', message: 'This page is too long to save. Take out some sections or rows.' }] }
  }
  return { ok: true, content }
}
