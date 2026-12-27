import { Fragment, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { WhatsAppLink } from '@/components/booking/ContactLinks'
import { BookLink } from './BookLink'
import { isSafeHref, parseInline } from './inline'
import { LandingStyles } from './landing-styles'
import type { InlineNode, LandingContent, LandingRenderers, Proof, Section } from './types'

// No 'use client' and nothing server only: the public page renders this on the server, the editor in the browser.

/** The fixed chrome around a landing page. `structuredData` goes right after the styles, where the page's JSON-LD has always sat. */
export function LandingFrame({ children, structuredData }: { children: ReactNode; structuredData?: ReactNode }) {
  return (
    <div className="lp">
      <LandingStyles />
      {structuredData}
      <a className="lp-skip" href="#content">Skip to the page</a>
      <header>
        <div className="lp-wrap lp-head-in">
          <Link className="lp-mark" href="/">Alexander Grant</Link>
          <WhatsAppLink className="lp-call lp-call-wa">WhatsApp<span className="max-[400px]:hidden">&nbsp;me</span></WhatsAppLink>
          <BookLink place="header" className="lp-call">Book a call</BookLink>
        </div>
      </header>
      <main id="content" className="lp-main">{children}</main>
      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-in">
          <p>Alexander Grant, New York</p>
          <p>
            <WhatsAppLink>WhatsApp me</WhatsAppLink> or email{' '}
            <a href="mailto:alexandergrantapp@gmail.com" style={{ overflowWrap: 'anywhere' }}>alexandergrantapp@gmail.com</a>
          </p>
        </div>
      </footer>
    </div>
  )
}

function drawInline(nodes: InlineNode[]): ReactNode[] {
  return nodes.map((node, i) => {
    if (node.type === 'text') return node.text
    const children = drawInline(node.children)
    if (node.type !== 'link') return node.type === 'bold' ? <strong key={i}>{children}</strong> : <em key={i}>{children}</em>
    const { href } = node
    if (href.startsWith('/')) return <Link key={i} className="lp-link" href={href}>{children}</Link>
    if (/^https?:/i.test(href)) {
      return (
        <a key={i} className="lp-link" href={href} target="_blank" rel="noopener noreferrer">
          {children}<span className="sr-only"> (opens in a new tab)</span>
        </a>
      )
    }
    return <a key={i} className="lp-link" href={href}>{children}</a>
  })
}

/** A rich field as markup. Text with no marks comes back as the bare string, so the HTML is what it was before marks existed. */
export function renderInline(text: string): ReactNode {
  const nodes = parseInline(text)
  if (nodes.length === 1 && nodes[0].type === 'text') return nodes[0].text
  return drawInline(nodes)
}

export const publicRenderers: Omit<LandingRenderers, 'booking'> = {
  field: (path, value, kind) => (kind === 'rich' ? renderInline(value) : value),
  // A draft can hold a slot with no picture chosen yet; next/image throws on an empty src.
  shot: (path, shot, { className, sizes, width, height }) =>
    shot?.image ? <Image className={className} src={shot.image} width={width} height={height} alt={shot.alt} sizes={sizes} /> : null,
  block: (ref, children) => children,
  item: (ref, children) => children,
  link: (path, link, { className, external }) => {
    if (!link || !isSafeHref(link.href)) return null
    if (!external) return <Link className={className} href={link.href}>{link.label}</Link>
    return (
      <a className={className} href={link.href} target="_blank" rel="noopener noreferrer">
        {link.label}<span className="sr-only"> (opens in a new tab)</span>
      </a>
    )
  },
}

// Plain functions rather than components, so `block` and `item` are handed the row's own element (section, li, p, article).

function drawSection(section: Section, list: 'before' | 'after', index: number, render: LandingRenderers) {
  const base = `${list}.${index}`
  const heading = render.field(`${base}.heading`, section.heading, 'plain')
  const picture = render.shot(`${base}.image`, section.image, { className: 'lp-sec-img', sizes: '(max-width: 860px) 100vw, 50vw', width: 1280, height: 800 })

  if (section.faq?.length) {
    return (
      <section className="lp-faq">
        <div className="lp-wrap">
          <div className="lp-faq-in">
            <h2 className="lp-h2">{heading}</h2>
            <div className="lp-faq-list">
              {section.faq.map(([q, a], i) => (
                <Fragment key={i}>
                  {render.item(
                    { type: 'faq', path: `${base}.faq.${i}`, index: i },
                    <div className="lp-faq-row">
                      <h3 className="lp-faq-q">{render.field(`${base}.faq.${i}.0`, q, 'plain')}</h3>
                      <p className="lp-faq-a">{render.field(`${base}.faq.${i}.1`, a, 'rich')}</p>
                    </div>,
                  )}
                </Fragment>
              ))}
            </div>
            {picture}
          </div>
        </div>
      </section>
    )
  }

  const more = render.link(`${base}.more`, section.more, { className: 'lp-textlink' })
  return (
    <section className="lp-sec">
      <div className="lp-wrap">
        <div className="lp-sec-in">
          <h2 className="lp-h2">{heading}</h2>
          <div className="lp-body">
            {section.body?.map((p, i) => (
              <Fragment key={i}>{render.item({ type: 'paragraph', path: `${base}.body.${i}`, index: i }, <p>{render.field(`${base}.body.${i}`, p, 'rich')}</p>)}</Fragment>
            ))}
            {section.bullets?.length ? (
              <ul className="lp-bullets">
                {section.bullets.map((bullet, i) => (
                  <Fragment key={i}>{render.item({ type: 'bullet', path: `${base}.bullets.${i}`, index: i }, <li>{render.field(`${base}.bullets.${i}`, bullet, 'rich')}</li>)}</Fragment>
                ))}
              </ul>
            ) : null}
            {section.steps?.length ? (
              <ol className="lp-steps">
                {section.steps.map(([head, text], i) => (
                  <Fragment key={i}>
                    {render.item(
                      { type: 'step', path: `${base}.steps.${i}`, index: i },
                      <li><span><b>{render.field(`${base}.steps.${i}.0`, head, 'plain')}</b> {render.field(`${base}.steps.${i}.1`, text, 'rich')}</span></li>,
                    )}
                  </Fragment>
                ))}
              </ol>
            ) : null}
            {picture}
            {more ? <p className="lp-more">{more}</p> : null}
          </div>
        </div>
      </div>
    </section>
  )
}

function drawProof(proof: Proof, index: number, render: LandingRenderers) {
  const base = `proofs.${index}`
  const site = render.link(`${base}.link`, proof.link && { href: proof.link.url, label: proof.link.site }, { className: 'lp-textlink', external: true })
  return (
    <article className={proof.shot ? 'lp-proof' : 'lp-proof lp-proof-bare'}>
      {render.shot(`${base}.shot`, proof.shot, { className: 'lp-proof-img', sizes: '(max-width: 1080px) 100vw, 56vw', width: 1280, height: 800 })}
      <h3 className="lp-proof-name">{render.field(`${base}.name`, proof.name, 'plain')}</h3>
      <p className="lp-sign">
        <span className="lp-sign-fig">{render.field(`${base}.sign.0`, proof.sign[0], 'plain')}</span>
        <span className="lp-sign-label">{render.field(`${base}.sign.1`, proof.sign[1], 'plain')}</span>
      </p>
      <p className="lp-proof-summary">{render.field(`${base}.summary`, proof.summary, 'rich')}</p>
      {proof.quote && (
        <blockquote className="lp-quote">
          “{render.field(`${base}.quote.0`, proof.quote[0], 'plain')}”<cite>{render.field(`${base}.quote.1`, proof.quote[1], 'plain')}</cite>
        </blockquote>
      )}
      {site ? <p className="lp-proof-site">{site}</p> : null}
    </article>
  )
}

/**
 * Everything inside the page's <main>: the folio and hero, the body run (`before` sections, the proofs,
 * `after` sections), the booking section and the related links. Every content string, picture slot,
 * block and row goes through `render`, so the public page and the editor draw the same markup.
 * `video` is the presenter beside the hero text, under it on a phone. `firstJob` is a section of its own straight after
 * the hero. The editor leaves both out.
 * `callMinutes` comes in as a prop because its home, lib/services/booking, cannot be bundled for the browser.
 */
export function LandingView({ content, render, callMinutes, video, firstJob }: { content: LandingContent; render: LandingRenderers; callMinutes: number; video?: ReactNode; firstJob?: ReactNode }) {
  return (
    <>
      <div className="lp-wrap">
        <p className="lp-folio"><span>{render.field('crumb', content.crumb, 'plain')}</span><span>Alexander Grant, New York</span></p>
        <div className="lp-hero">
          <h1 className="lp-h1">{render.field('h1', content.h1, 'plain')}</h1>
          <p className="lp-lead">{render.field('lead', content.lead, 'rich')}</p>
          <div className="lp-actions">
            <BookLink place="hero" className="lp-lit">Book a free {callMinutes} minute call</BookLink>
            <WhatsAppLink className="lp-textlink">WhatsApp me</WhatsAppLink>
            <a className="lp-textlink" href="#ask">Ask me by email</a>
          </div>
          {video}
        </div>
      </div>

      {firstJob && (
        <section className="lp-first" id="first-job">
          <div className="lp-wrap">{firstJob}</div>
        </section>
      )}

      {content.before.map((section, index) => (
        <Fragment key={index}>{render.block({ kind: 'section', list: 'before', index }, drawSection(section, 'before', index, render))}</Fragment>
      ))}

      {render.block(
        { kind: 'proofs' },
        <section className="lp-proof-sec">
          <div className="lp-wrap">
            <h2 className="lp-h2">{render.field('proofHeading', content.proofHeading, 'plain')}</h2>
            <div className="lp-proofs">
              {content.proofs.map((proof, index) => (
                <Fragment key={index}>{render.item({ type: 'proof', path: `proofs.${index}`, index }, drawProof(proof, index, render))}</Fragment>
              ))}
            </div>
          </div>
        </section>,
      )}

      {content.after.map((section, index) => (
        <Fragment key={index}>{render.block({ kind: 'section', list: 'after', index }, drawSection(section, 'after', index, render))}</Fragment>
      ))}

      {render.booking()}

      <section className="lp-sec lp-related-sec">
        <div className="lp-wrap">
          <div className="lp-sec-in">
            <h2 className="lp-h2">Related</h2>
            <ul className="lp-related">
              {content.related.map((row, index) => (
                <Fragment key={index}>{render.item({ type: 'related', path: `related.${index}`, index }, <li>{render.link(`related.${index}`, row, { className: 'lp-textlink' })}</li>)}</Fragment>
              ))}
              <li><Link className="lp-textlink" href="/articles">Articles</Link></li>
              <li><Link className="lp-textlink" href="/">All of my work</Link></li>
            </ul>
          </div>
        </div>
      </section>
    </>
  )
}
