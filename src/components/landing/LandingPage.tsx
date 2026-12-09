import Image from 'next/image'
import Link from 'next/link'
import type { Metadata, Viewport } from 'next'
import { Suspense } from 'react'
import { CALL_MINUTES } from '@/lib/services/booking'
import { BookingFlow } from '@/components/booking/BookingFlow'
import { BookingFlowStyles } from '@/components/booking/BookingStyles'
import { WhatsAppLink } from '@/components/booking/ContactLinks'
import { EnquiryForm } from '@/components/EnquiryForm'

const SITE_URL = 'https://alexandergrant.app'

/**
 * One lit sign per client: a figure or a single word, then what it stands for.
 * A proof with nothing public to show (a private back office) leaves out the screenshot and the link.
 */
export type Proof = { name: string; summary: string; sign: [string, string]; quote?: [string, string]; link?: { url: string; site: string }; shot?: { image: string; alt: string } }
/**
 * `faq` turns a section into question and answer rows, also published as FAQPage structured data.
 * `more` is one link at the foot of the section, to the article that backs up what the section says.
 */
export type Section = { heading: string; body?: string[]; bullets?: string[]; steps?: [string, string][]; faq?: [string, string][]; more?: { href: string; label: string } }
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

type Query = Record<string, string | string[] | undefined>

export function landingMetadata(content: LandingContent): Metadata {
  const url = `${SITE_URL}${content.path}`
  const shot = content.proofs.find(p => p.shot)?.shot
  return {
    title: content.title,
    description: content.description,
    alternates: { canonical: url },
    openGraph: { title: content.title, description: content.description, url, type: 'website', images: shot ? [`${SITE_URL}${shot.image}`] : undefined },
    twitter: { card: 'summary_large_image', title: content.title, description: content.description },
  }
}

export const landingViewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#130d09',
}

// The After hours kit (DESIGN.md), scoped to this page so it holds without the homepage's styles.
// The booking flow at the foot is the lit thing; the rest sits in the dark at full reading contrast.
const STYLES = `
  :root:has(.lp), .lp {
    --night: oklch(16.5% .014 55);
    --night-2: oklch(20% .017 58);
    --field: oklch(21.5% .02 65);
    --line: oklch(34% .02 62);
    --cream: oklch(93% .02 82);
    --dim: oklch(77% .028 75);
    --faint: oklch(66% .03 70);
    --lamp: oklch(86% .115 80);
    --lamp-core: oklch(94% .06 86);
    --bloom: oklch(75% .15 62);
    --gutter: clamp(20px, 4vw, 64px);
    --display: 'Imbue', 'Didot', serif;
    --sans: 'Commissioner', 'Helvetica Neue', sans-serif;
    --ease: cubic-bezier(.22, 1, .36, 1);
  }
  html:has(.lp) { background: var(--night); color-scheme: dark; }
  .lp { position: relative; isolation: isolate; overflow-x: clip; display: flex; flex-direction: column; min-height: 100svh; background: var(--night); color: var(--cream); font: 400 1.125rem/1.62 var(--sans); -webkit-font-smoothing: antialiased; }
  /* Film grain over everything, very faint. */
  .lp::after { content: ''; position: absolute; inset: 0; z-index: 50; pointer-events: none; opacity: .07; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
  .lp ::selection { background: var(--lamp); color: var(--night); }
  .lp :where(a) { color: inherit; }
  .lp :focus-visible { outline: 2px solid var(--lamp); outline-offset: 4px; }
  .lp [tabindex="-1"]:focus { outline: none; }
  .lp .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .lp-wrap { width: min(1440px, 100%); margin: 0 auto; padding: 0 var(--gutter); }
  .lp a.lp-skip { position: absolute; left: var(--gutter); top: -80px; z-index: 60; padding: 12px 18px; background: var(--lamp); color: var(--night); font-weight: 700; text-decoration: none; }
  .lp a.lp-skip:focus { top: 12px; }
  :is(.lp-h1, .lp-h2, .lp-proof-name) { margin: 0; font-family: var(--display); font-weight: 500; letter-spacing: -.005em; text-wrap: balance; }

  .lp-head-in { display: flex; align-items: center; gap: clamp(20px, 2.6vw, 40px); height: 88px; }
  .lp a.lp-mark { display: inline-flex; align-items: center; min-height: 44px; margin-right: auto; font: 600 1.75rem/1 var(--display); text-decoration: none; }
  .lp a.lp-call { display: inline-flex; align-items: center; min-height: 44px; font-size: 1.0625rem; font-weight: 700; color: var(--lamp); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }

  .lp-main { flex: 1; }
  .lp-folio { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 24px; margin: 0; padding-top: 12px; border-top: 1px solid var(--line); color: var(--dim); font-size: 1.0625rem; line-height: 1.45; }
  .lp-folio span:first-child { color: var(--cream); }

  .lp-textlink { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; font-size: 1.0625rem; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 1px; }
  .lp-textlink:hover { text-decoration-thickness: 2px; }

  /* Wide screens: the headline across the top, then the promise and the two ways in stepped onto the body column below. */
  .lp-hero { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); grid-template-areas: "h1 h1" ". lead" ". actions"; gap: 0 clamp(40px, 7vw, 120px); padding: clamp(48px, 7vw, 112px) 0 clamp(72px, 9vw, 136px); }
  .lp-hero .lp-h1 { grid-area: h1; }
  .lp-hero .lp-lead { grid-area: lead; margin-top: clamp(24px, 3vw, 40px); }
  .lp-hero .lp-actions { grid-area: actions; }
  .lp-h1 { max-width: 12.5em; font-size: clamp(2.75rem, 5.1vw, 5.1rem); line-height: .98; }
  .lp-lead { margin: 22px 0 0; max-width: 40ch; font-size: clamp(1.25rem, 1.6vw, 1.5rem); line-height: 1.5; text-wrap: pretty; }
  .lp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 30px; margin-top: 30px; }
  .lp a.lp-quiet { display: inline-flex; align-items: center; min-height: 52px; padding: 0 24px; border: 1px solid oklch(93% .02 82 / .7); border-radius: 2px; color: var(--cream); font-weight: 700; font-size: 1.0625rem; text-decoration: none; transition: border-color .3s, background .3s; }
  .lp a.lp-quiet:hover { border-color: var(--cream); background: oklch(93% .02 82 / .06); }

  /* Plain sections read as one ruled list: question on the left, answer on the right. */
  .lp-sec-in { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 18px clamp(40px, 7vw, 120px); padding: clamp(36px, 4.4vw, 60px) 0; border-top: 1px solid var(--line); }
  .lp-main > .lp-wrap + .lp-sec .lp-sec-in { border-top-color: oklch(86% .115 80 / .45); }
  .lp-proof-sec + .lp-sec .lp-sec-in { border-top: 0; padding-top: clamp(64px, 8vw, 112px); }
  .lp-sec:has(+ .lp-proof-sec) .lp-sec-in, .lp-sec:has(+ .lp-book) .lp-sec-in { padding-bottom: clamp(64px, 8vw, 112px); }
  .lp-h2 { max-width: 14ch; font-size: clamp(1.875rem, 2.8vw, 2.75rem); line-height: 1.04; }
  .lp-body > p { margin: 0; max-width: 60ch; text-wrap: pretty; }
  .lp-body > p + p { margin-top: 14px; }
  .lp-bullets, .lp-steps { list-style: none; margin: 0; padding: 0; }
  .lp-body > p + :is(.lp-bullets, .lp-steps) { margin-top: 22px; border-top: 1px solid var(--line); }
  .lp-bullets li { max-width: 60ch; padding: 14px 0; border-bottom: 1px solid var(--line); }
  .lp-bullets li:last-child { border-bottom: 0; padding-bottom: 0; }
  .lp-bullets:first-child li:first-child { padding-top: 4px; }
  .lp-steps { counter-reset: step; }
  .lp-steps li { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: 0 16px; max-width: 60ch; padding: 20px 0; border-bottom: 1px solid var(--line); }
  .lp-steps li:last-child { border-bottom: 0; padding-bottom: 0; }
  .lp-steps:first-child li:first-child { padding-top: 4px; }
  .lp-steps li::before { counter-increment: step; content: counter(step); font: 400 1.75rem/1.1 var(--display); color: var(--dim); font-variant-numeric: lining-nums tabular-nums; }
  .lp-steps li > span { color: var(--dim); }
  .lp-body > .lp-more { margin: 18px 0 0; }
  .lp-steps b { display: block; margin-bottom: 4px; font: 500 1.5rem/1.15 var(--display); color: var(--cream); }

  /* The clients, lifted under a pool of lamplight: the screen large, the figures beside it. */
  .lp-proof-sec { padding: clamp(80px, 10vw, 150px) 0 clamp(88px, 11vw, 160px); background: radial-gradient(ellipse 56% 380px at 50% 0, oklch(75% .15 62 / .11), transparent 100%), var(--night-2); }
  .lp-proof-sec .lp-h2 { max-width: 16ch; font-size: clamp(2.25rem, 4.4vw, 4.25rem); line-height: 1.02; }
  .lp-proofs { display: grid; gap: clamp(72px, 9vw, 140px); margin-top: clamp(40px, 5vw, 72px); }
  .lp-proof { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); grid-template-rows: repeat(5, auto) 1fr; gap: 0 clamp(32px, 5vw, 96px); align-items: start; }
  .lp-proof-img { grid-column: 1; grid-row: 1 / -1; display: block; width: 100%; height: auto; background: var(--night); filter: brightness(.86) saturate(.92); }
  .lp-proof > :not(.lp-proof-img) { grid-column: 2; }
  .lp-proof-name { font-size: clamp(2rem, 3vw, 2.75rem); line-height: 1.04; }
  .lp-sign { margin: clamp(24px, 3vw, 40px) 0 0; }
  .lp-sign-fig { display: block; font: 400 clamp(5rem, 10vw, 9.5rem)/.8 var(--display); letter-spacing: -.02em; font-variant-numeric: lining-nums; color: var(--lamp-core); text-shadow: 0 0 .03em oklch(90% .1 82 / .85), 0 0 .14em oklch(75% .15 62 / .55), 0 0 .42em oklch(75% .15 62 / .32); }
  .lp-sign-label { display: block; margin-top: 18px; max-width: 22ch; font-weight: 700; font-size: 1.25rem; line-height: 1.35; text-wrap: balance; }
  .lp-proof-summary { margin: 28px 0 0; max-width: 40ch; font-size: 1.25rem; line-height: 1.55; text-wrap: pretty; }
  .lp-quote { margin: 32px 0 0; max-width: 24ch; font: 400 clamp(1.75rem, 2.4vw, 2.375rem)/1.14 var(--display); }
  .lp-quote cite { display: block; margin-top: 14px; font: 400 1.0625rem/1.4 var(--sans); font-style: normal; color: var(--dim); }
  .lp-proof-site { margin: 28px 0 0; padding-top: 10px; border-top: 1px solid var(--line); }
  /* A proof with nothing public to show: the sign stands where the screen would, and larger. */
  .lp-proof-bare .lp-sign { grid-column: 1; grid-row: 1 / -1; margin: 0; }
  .lp-proof-bare .lp-sign-fig { font-size: clamp(5.5rem, 13vw, 12.5rem); }

  /* Questions people search for, answered in the open: the heading across the top, then ruled rows, question left and answer right. */
  .lp-faq-in { padding: clamp(48px, 6vw, 88px) 0 clamp(56px, 7vw, 100px); border-top: 1px solid var(--line); }
  .lp-faq .lp-h2 { max-width: 16ch; font-size: clamp(2.25rem, 4.4vw, 4.25rem); line-height: 1.02; }
  .lp-faq-list { margin-top: clamp(28px, 3.6vw, 52px); }
  .lp-faq-row { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 8px clamp(40px, 7vw, 120px); padding: clamp(20px, 2.4vw, 32px) 0; border-top: 1px solid var(--line); }
  .lp-faq-row:last-child { padding-bottom: 0; }
  .lp-faq-q { margin: 0; max-width: 20ch; font: 500 clamp(1.5rem, 2vw, 1.875rem)/1.14 var(--display); letter-spacing: -.005em; text-wrap: balance; }
  .lp-faq-a { margin: 0; max-width: 60ch; text-wrap: pretty; }

  /* The close: a short promise on the left, the booking flow on the right. */
  .lp-book { scroll-margin-top: 0; padding: clamp(72px, 9vw, 136px) 0 clamp(80px, 10vw, 140px); background: radial-gradient(ellipse 50% 60% at 18% 100%, oklch(75% .15 62 / .09), transparent 100%), var(--night-2); }
  .lp-book-in { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 48px clamp(40px, 7vw, 120px); align-items: start; }
  .lp-book .lp-h2 { max-width: 9ch; font-size: clamp(2.5rem, 5vw, 4.75rem); line-height: .96; }
  .lp-book-intro p { margin: 22px 0 0; max-width: 38ch; font-size: 1.25rem; line-height: 1.55; text-wrap: pretty; }
  .lp-book-intro p + p { margin-top: 14px; color: var(--dim); font-size: 1.125rem; }
  .lp-book-intro p a { padding-block: 12px; color: var(--cream); font-weight: 700; text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 1px; }
  .lp-ask { scroll-margin-top: 24px; margin-top: 28px; padding-top: 22px; border-top: 1px solid var(--line); max-width: 38ch; }
  .lp-ask-head { margin: 0 0 14px; font: 700 1.125rem/1.4 var(--sans); }

  .lp-related-sec .lp-sec-in { padding-top: clamp(40px, 5vw, 64px); padding-bottom: clamp(48px, 6vw, 80px); border-top: 0; }
  .lp-related-sec .lp-h2 { font: 700 1.0625rem/1.4 var(--sans); letter-spacing: 0; padding-top: 10px; }
  .lp-related { list-style: none; margin: 0; padding: 0; }
  .lp-related li + li { border-top: 1px solid var(--line); }
  .lp-related .lp-textlink { padding-block: 4px; }

  .lp-foot { border-top: 1px solid var(--line); }
  .lp-foot-in { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 24px; padding-top: 22px; padding-bottom: 22px; color: var(--dim); font-size: 1.0625rem; }
  .lp-foot p { margin: 0; }
  .lp-foot a { display: inline-flex; align-items: center; min-height: 44px; color: var(--dim); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; transition: color .3s; }
  .lp-foot a:hover { color: var(--cream); }

  @media (prefers-reduced-motion: reduce) {
    .lp *, .lp *::before, .lp *::after { transition: none !important; }
  }

  @media (max-width: 1080px) {
    .lp-hero { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; grid-template-areas: "h1" "lead" "actions"; }
    .lp-hero .lp-lead { margin-top: 22px; }
    .lp-proof, .lp-book-in { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; }
    .lp-proof-img { grid-row: auto; margin-bottom: 28px; }
    .lp-proof > :not(.lp-proof-img) { grid-column: 1; }
    .lp-proof-bare .lp-sign { grid-row: auto; margin-top: clamp(24px, 3vw, 40px); }
    .lp-proof-summary { max-width: 44ch; }
  }
  @media (max-width: 860px) {
    .lp-sec-in, .lp-faq-row { grid-template-columns: minmax(0, 1fr); }
    .lp-faq-q { max-width: none; }
  }
  @media (max-width: 760px) {
    .lp-head-in { height: 68px; }
    .lp a.lp-mark { font-size: 1.5rem; }
    .lp-h1 { font-size: clamp(2.6rem, 11.4vw, 3.4rem); line-height: 1; }
    .lp-hero .lp-lead { margin-top: 18px; }
    .lp-actions { margin-top: 26px; gap: 6px 24px; }
    .lp-sign-fig { font-size: clamp(5rem, 26vw, 7rem); }
    .lp-book .lp-h2 { font-size: clamp(2.5rem, 12vw, 3.5rem); }
    .lp-foot-in { flex-direction: column; align-items: flex-start; gap: 0; }
  }
`

function SectionBlock({ section }: { section: Section }) {
  if (section.faq) {
    return (
      <section className="lp-faq">
        <div className="lp-wrap">
          <div className="lp-faq-in">
            <h2 className="lp-h2">{section.heading}</h2>
            <div className="lp-faq-list">
              {section.faq.map(([q, a]) => (
                <div className="lp-faq-row" key={q}>
                  <h3 className="lp-faq-q">{q}</h3>
                  <p className="lp-faq-a">{a}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    )
  }
  return (
    <section className="lp-sec">
      <div className="lp-wrap">
        <div className="lp-sec-in">
          <h2 className="lp-h2">{section.heading}</h2>
          <div className="lp-body">
            {section.body?.map(p => <p key={p}>{p}</p>)}
            {section.bullets && <ul className="lp-bullets">{section.bullets.map(b => <li key={b}>{b}</li>)}</ul>}
            {section.steps && (
              <ol className="lp-steps">
                {section.steps.map(([head, text]) => <li key={head}><span><b>{head}</b> {text}</span></li>)}
              </ol>
            )}
            {section.more && <p className="lp-more"><Link className="lp-textlink" href={section.more.href}>{section.more.label}</Link></p>}
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * One search landing page: the case in plain text, real client figures, and the booking flow at the foot.
 *
 * The page never waits on the calendar. The flow is `lazy`: a first visit renders a gate with no
 * slot lookup, and the times load when the visitor reaches the section. Once the query carries a
 * time zone or a step the flow does look slots up, inside Suspense, so the rest of the page is
 * already on screen. The left column's ways to reach Alex are plain markup and always there.
 */
export function LandingPage({ content, searchParams }: { content: LandingContent; searchParams: Promise<Query> }) {
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: content.crumb, item: `${SITE_URL}${content.path}` },
    ],
  }
  const questions = [...content.before, ...content.after].flatMap(s => s.faq ?? [])
  const faq = questions.length > 0 && {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  }
  return (
    <div className="lp">
      <style>{STYLES}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      {faq && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faq).replace(/</g, '\\u003c') }} />}
      <a className="lp-skip" href="#content">Skip to the page</a>
      <header>
        <div className="lp-wrap lp-head-in">
          <Link className="lp-mark" href="/">Alexander Grant</Link>
          <a className="lp-call" href="#book">Book a call</a>
        </div>
      </header>
      <main id="content" className="lp-main">
        <div className="lp-wrap">
          <p className="lp-folio"><span>{content.crumb}</span><span>Alexander Grant, New York</span></p>
          <div className="lp-hero">
            <h1 className="lp-h1">{content.h1}</h1>
            <p className="lp-lead">{content.lead}</p>
            <div className="lp-actions">
              <a className="lp-quiet" href="#book">Book a {CALL_MINUTES} minute call</a>
              <WhatsAppLink className="lp-textlink">Message me on WhatsApp</WhatsAppLink>
              <a className="lp-textlink" href="#ask">Ask me by email</a>
            </div>
          </div>
        </div>

        {content.before.map(s => <SectionBlock key={s.heading} section={s} />)}

        <section className="lp-proof-sec">
          <div className="lp-wrap">
            <h2 className="lp-h2">{content.proofHeading}</h2>
            <div className="lp-proofs">
              {content.proofs.map(proof => (
                <article key={proof.name} className={proof.shot ? 'lp-proof' : 'lp-proof lp-proof-bare'}>
                  {proof.shot && <Image className="lp-proof-img" src={proof.shot.image} width={1280} height={800} alt={proof.shot.alt} sizes="(max-width: 1080px) 100vw, 56vw" />}
                  <h3 className="lp-proof-name">{proof.name}</h3>
                  <p className="lp-sign"><span className="lp-sign-fig">{proof.sign[0]}</span><span className="lp-sign-label">{proof.sign[1]}</span></p>
                  <p className="lp-proof-summary">{proof.summary}</p>
                  {proof.quote && <blockquote className="lp-quote">“{proof.quote[0]}”<cite>{proof.quote[1]}</cite></blockquote>}
                  {proof.link && (
                    <p className="lp-proof-site">
                      <a className="lp-textlink" href={proof.link.url} target="_blank" rel="noopener noreferrer">{proof.link.site}<span className="sr-only"> (opens in a new tab)</span></a>
                    </p>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>

        {content.after.map(s => <SectionBlock key={s.heading} section={s} />)}

        <section className="lp-book" id="book">
          <div className="lp-wrap lp-book-in">
            <div className="lp-book-intro">
              <h2 className="lp-h2">Book a {CALL_MINUTES} minute call</h2>
              <p>It’s free, and there’s no pitch. Tell me what’s wearing you down and I’ll tell you honestly whether I can help.</p>
              <p>Rather write? <WhatsAppLink>Message me on WhatsApp</WhatsAppLink>, or ask by email below.</p>
              <p>Times not showing? <Link href={`/book?source=${encodeURIComponent(content.path)}`} prefetch={false}>Use the booking page</Link></p>
              <div className="lp-ask" id="ask">
                <h3 className="lp-ask-head">Or ask me by email</h3>
                <EnquiryForm source="landing" />
              </div>
            </div>
            <Suspense
              fallback={
                <div className="bk-flow">
                  <BookingFlowStyles />
                  <h3 className="bk-h2">Pick a day and time</h3>
                  <p className="bk-copy" role="status">Finding open times…</p>
                </div>
              }
            >
              <BookingFlow searchParams={searchParams} basePath={content.path} headingLevel={3} anchor="#book" standalone lazy enquiryHref="#ask" />
            </Suspense>
          </div>
        </section>

        <section className="lp-sec lp-related-sec">
          <div className="lp-wrap">
            <div className="lp-sec-in">
              <h2 className="lp-h2">Related</h2>
              <ul className="lp-related">
                {content.related.map(r => <li key={r.href}><Link className="lp-textlink" href={r.href}>{r.label}</Link></li>)}
                <li><Link className="lp-textlink" href="/articles">Articles</Link></li>
                <li><Link className="lp-textlink" href="/">All of my work</Link></li>
              </ul>
            </div>
          </div>
        </section>
      </main>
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
