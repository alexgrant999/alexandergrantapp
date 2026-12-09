import type { ReactNode } from 'react'

/** A picture on the page. `image` is always a path on this site: a file in /public, or `/media/<key>` for an upload. */
export type Shot = { image: string; alt: string }

/**
 * One lit sign per client: a figure or a single word, then what it stands for.
 * A proof with nothing public to show (a private back office) leaves out the screenshot and the link.
 */
export type Proof = { name: string; summary: string; sign: [string, string]; quote?: [string, string]; link?: { url: string; site: string }; shot?: Shot }

/**
 * `faq` turns a section into question and answer rows, also published as FAQPage structured data.
 * `more` is one link at the foot of the section, to the article that backs up what the section says.
 * `image` is one picture shown under the section's text.
 */
export type Section = { heading: string; body?: string[]; bullets?: string[]; steps?: [string, string][]; faq?: [string, string][]; more?: { href: string; label: string }; image?: Shot }

export type LandingContent = {
  path: string
  crumb: string
  title: string
  description: string
  h1: string
  lead: string
  before: Section[]
  proofHeading: string
  proofs: Proof[]
  after: Section[]
  related: { href: string; label: string }[]
}

/**
 * Rich fields may carry three inline marks, stored as text: **bold**, *italic* and [label](href).
 * Nothing else is markup. Rich fields: `lead`, section `body` paragraphs, `bullets`, the text half of a
 * step, the answer half of a faq row, and a proof's `summary`. Every other string is plain.
 */
export type FieldKind = 'plain' | 'rich'

/**
 * A dot path into LandingContent, array indexes included:
 * 'h1', 'lead', 'before.1.heading', 'before.1.body.0', 'after.0.steps.2.1', 'after.0.faq.3.0',
 * 'proofs.0.sign.0', 'proofs.0.quote.1', 'proofs.0.link.site', 'related.0.label', 'before.0.more.label'.
 */
export type FieldPath = string

/** Where a movable block sits. The page body is one ordered run: the `before` sections, the proofs block, the `after` sections. */
export type BlockRef = { kind: 'section'; list: 'before' | 'after'; index: number } | { kind: 'proofs' }

/** One row inside a block that can be moved or removed on its own. `path` is the row's own path, for example 'before.0.bullets.2' or 'proofs.1' or 'related.0'. */
export type ItemRef = { type: 'paragraph' | 'bullet' | 'step' | 'faq' | 'proof' | 'related'; path: FieldPath; index: number }

/**
 * How LandingView draws each editable part. The public page passes renderers that output plain
 * markup. The editor passes renderers that output editable fields and drag handles. LandingView
 * itself never knows which one it has.
 */
export type LandingRenderers = {
  /** The inside of an element that holds one string. The view supplies the element and its class. */
  field: (path: FieldPath, value: string, kind: FieldKind) => ReactNode
  /** A picture slot. `shot` is undefined when the slot is empty; the public renderer then draws nothing. */
  shot: (path: FieldPath, shot: Shot | undefined, props: { className: string; sizes: string; width: number; height: number }) => ReactNode
  /** Wraps a whole section, or the proofs block. Must return `children` with nothing added on the public page. */
  block: (ref: BlockRef, children: ReactNode) => ReactNode
  /** Wraps one row. Must return `children` with nothing added on the public page. */
  item: (ref: ItemRef, children: ReactNode) => ReactNode
  /**
   * A link whose text and target both come from content: a section's `more`, a `related` row, a proof's site link.
   * `link` is undefined when an optional link is absent; the public renderer then draws nothing.
   * A proof's `link` is passed as { href: link.url, label: link.site }.
   */
  link: (path: FieldPath, link: { href: string; label: string } | undefined, props: { className: string; external?: boolean }) => ReactNode
  /** The booking section. The editor draws a still placeholder here; the public page draws the live flow. */
  booking: () => ReactNode
}

/** Rich text parsed into marks. Links never nest inside links. */
export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'bold' | 'italic'; children: InlineNode[] }
  | { type: 'link'; href: string; children: InlineNode[] }
