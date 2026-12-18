import Link from 'next/link'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { CALL_MINUTES } from '@/lib/services/booking'
import { WhatsAppLink } from '@/components/booking/ContactLinks'
import { ARTICLES, SITE_URL, articleUrl, formatArticleDate, type Article } from './articles'

export function articleMetadata(article: Article): Metadata {
  const url = articleUrl(article)
  return {
    title: article.metaTitle,
    description: article.description,
    alternates: { canonical: url },
    openGraph: {
      title: article.metaTitle,
      description: article.description,
      url,
      type: 'article',
      publishedTime: article.published,
      modifiedTime: article.modified,
      authors: ['Alexander Grant'],
      images: [`${SITE_URL}${article.image}`],
    },
    twitter: { card: 'summary_large_image', title: article.metaTitle, description: article.description },
  }
}

export const articleViewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#130d09',
}

// Reading pages in the After hours kit (DESIGN.md): one column at a comfortable measure in the dark,
// then the call to action lifted under a pool of lamplight with the page's one lit button.
const STYLES = `
  :root:has(.art), .art {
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
  html:has(.art) { background: var(--night); color-scheme: dark; }
  .art { position: relative; isolation: isolate; overflow-x: clip; display: flex; flex-direction: column; min-height: 100svh; background: var(--night); color: var(--cream); font: 400 1.125rem/1.62 var(--sans); -webkit-font-smoothing: antialiased; }
  /* Film grain over everything, very faint. */
  .art::after { content: ''; position: absolute; inset: 0; z-index: 50; pointer-events: none; opacity: .07; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
  .art ::selection { background: var(--lamp); color: var(--night); }
  .art :where(a) { color: inherit; }
  .art :focus-visible { outline: 2px solid var(--lamp); outline-offset: 4px; }
  .art .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
  .art :where(h1, h2, h3) { margin: 0; font-family: var(--display); font-weight: 500; letter-spacing: -.005em; text-wrap: balance; }
  .art :where(p) { margin: 0; text-wrap: pretty; }
  .art-wrap { width: min(1440px, 100%); margin: 0 auto; padding: 0 var(--gutter); }
  .art a.art-skip { position: absolute; left: var(--gutter); top: -80px; z-index: 60; padding: 12px 18px; background: var(--lamp); color: var(--night); font-weight: 700; text-decoration: none; }
  .art a.art-skip:focus { top: 12px; }

  .art-head-in { display: flex; align-items: center; gap: clamp(20px, 2.6vw, 40px); height: 88px; }
  .art a.art-mark { display: inline-flex; align-items: center; min-height: 44px; margin-right: auto; font: 600 1.75rem/1 var(--display); text-decoration: none; }
  .art a.art-call { white-space: nowrap; display: inline-flex; align-items: center; min-height: 44px; font-size: 1.0625rem; font-weight: 700; color: var(--lamp); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }
  .art a.art-call-wa { color: var(--cream); }

  .art-main { flex: 1; }
  .art-folio { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 24px; padding-top: 12px; border-top: 1px solid var(--line); color: var(--dim); font-size: 1.0625rem; line-height: 1.45; }
  .art-folio span:first-child { color: var(--cream); }

  .art-textlink { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; font-size: 1.0625rem; text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 1px; }
  .art-textlink:hover { text-decoration-thickness: 2px; }

  .art-top { padding: clamp(48px, 7vw, 112px) 0 0; }
  .art-h1 { max-width: 14em; font-size: clamp(2.75rem, 4.8vw, 4.75rem); line-height: 1; }
  .art-lead { margin-top: 22px; max-width: 54ch; font-size: clamp(1.125rem, 1.35vw, 1.25rem); line-height: 1.6; }
  .art-meta { margin-top: 18px; color: var(--dim); font-size: 1.0625rem; font-variant-numeric: lining-nums tabular-nums; }

  /* The body: one column, ruled lists, numbered steps with their own headings. */
  .art-body { max-width: 68ch; margin-top: clamp(40px, 5vw, 64px); padding: clamp(28px, 3.4vw, 44px) 0 clamp(80px, 10vw, 136px); border-top: 1px solid oklch(86% .115 80 / .45); }
  .art-body h2 { margin-top: clamp(52px, 6.4vw, 84px); font-size: clamp(1.875rem, 2.8vw, 2.5rem); line-height: 1.06; }
  .art-body > h2:first-child { margin-top: 0; }
  .art-body h3 { margin-top: 32px; font-size: 1.5rem; line-height: 1.2; }
  .art-body p { margin-top: 16px; }
  .art-body h2 + p { margin-top: 18px; }
  .art-body p a, .art-body li a { padding-block: 12px; font-weight: 700; text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 1px; }
  .art-body ul, .art-body ol { list-style: none; margin: 22px 0 0; padding: 0; border-top: 1px solid var(--line); }
  .art-body ul li { padding: 13px 0; border-bottom: 1px solid var(--line); }
  .art-body ol { counter-reset: step; }
  .art-body ol li { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: 0 16px; padding: 20px 0; border-bottom: 1px solid var(--line); }
  .art-body ol li::before { counter-increment: step; content: counter(step); font: 400 1.75rem/1.1 var(--display); color: var(--dim); font-variant-numeric: lining-nums tabular-nums; }
  .art-body ol b { display: block; margin-bottom: 6px; font: 500 1.5rem/1.15 var(--display); }
  .art-body ul + p, .art-body ol + p { margin-top: 22px; }
  .art-figure { margin: clamp(28px, 3.4vw, 44px) 0 0; }
  .art-figure img { display: block; width: 100%; height: auto; background: var(--night-2); filter: brightness(.86) saturate(.92); }
  .art-figure figcaption { margin-top: 10px; color: var(--dim); font-size: 1.0625rem; }

  /* The close: lifted, the largest words after the title, and the one lit button. */
  .art-cta { padding: clamp(72px, 9vw, 136px) 0 clamp(80px, 10vw, 140px); background: radial-gradient(ellipse 50% 60% at 18% 100%, oklch(75% .15 62 / .09), transparent 100%), var(--night-2); }
  .art-cta-in { display: grid; grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); gap: 28px clamp(40px, 7vw, 130px); align-items: end; }
  .art-cta h2 { max-width: 10ch; font-size: clamp(2.5rem, 5.4vw, 5.25rem); line-height: .94; }
  .art-cta p { max-width: 40ch; font-size: 1.25rem; line-height: 1.55; }
  .art-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin-top: 28px; }
  .art a.art-quiet { display: inline-flex; align-items: center; min-height: 56px; padding: 0 28px; border: 1px solid oklch(93% .02 82 / .7); border-radius: 2px; color: var(--cream); font-weight: 700; font-size: 1.125rem; text-decoration: none; transition: border-color .3s, background .3s; }
  .art a.art-quiet:hover { border-color: var(--cream); background: oklch(93% .02 82 / .06); }
  .art a.art-button { display: inline-flex; align-items: center; justify-content: center; min-height: 56px; padding: 0 28px; border-radius: 2px; background: var(--lamp); color: var(--night); font-weight: 700; font-size: 1.125rem; text-decoration: none; box-shadow: 0 0 40px -6px oklch(75% .15 62 / .55); transition: background .3s, box-shadow .3s; }
  .art a.art-button:hover { background: var(--lamp-core); box-shadow: 0 0 56px -4px oklch(75% .15 62 / .7); }

  .art-more-in { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 12px clamp(40px, 7vw, 120px); padding-top: clamp(40px, 5vw, 64px); padding-bottom: clamp(48px, 6vw, 80px); }
  .art-more h2 { padding-top: 10px; font: 700 1.0625rem/1.4 var(--sans); letter-spacing: 0; }
  .art-more ul { list-style: none; margin: 0; padding: 0; }
  .art-more li + li { border-top: 1px solid var(--line); }
  .art-more .art-textlink { padding-block: 4px; }

  /* The index: a dated list, the date on the left like a day book. */
  .art-index { padding: clamp(40px, 5vw, 64px) 0 clamp(80px, 10vw, 136px); }
  .art-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid oklch(86% .115 80 / .45); }
  .art-list li { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 9fr); grid-template-areas: "date title" "date lead"; gap: 8px clamp(24px, 4vw, 64px); padding: clamp(24px, 2.8vw, 36px) 0; border-bottom: 1px solid var(--line); }
  .art-list h2 { grid-area: title; max-width: 30ch; font-size: clamp(1.875rem, 2.8vw, 2.75rem); line-height: 1.04; }
  .art-list h2 a { display: inline-block; padding-block: 4px; text-decoration: none; transition: color .3s; }
  .art-list h2 a:hover { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; }
  .art-list-lead { grid-area: lead; max-width: 60ch; color: var(--dim); }
  .art-list .art-meta { grid-area: date; margin: 0; padding-top: .55em; color: var(--cream); }
  .art-list .art-meta time { font: 600 1.5rem/1.1 var(--display); }

  .art-foot { border-top: 1px solid var(--line); }
  .art-foot-in { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 24px; padding-top: 22px; padding-bottom: 22px; color: var(--dim); font-size: 1.0625rem; }
  .art-foot a { display: inline-flex; align-items: center; min-height: 44px; color: var(--dim); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 6px; transition: color .3s; }
  .art-foot a:hover { color: var(--cream); }

  @media (prefers-reduced-motion: reduce) {
    .art *, .art *::before, .art *::after { transition: none !important; }
  }

  @media (max-width: 860px) {
    .art-cta-in, .art-more-in { grid-template-columns: minmax(0, 1fr); }
    .art-cta-in { align-items: start; }
    .art-list li { grid-template-columns: minmax(0, 1fr); grid-template-areas: "date" "title" "lead"; gap: 6px; }
    .art-list .art-meta { padding-top: 0; color: var(--dim); }
    .art-list .art-meta time { font-size: 1.25rem; }
  }
  @media (max-width: 760px) {
    .art-head-in { height: 68px; gap: 16px; }
    .art a.art-mark { font-size: 1.5rem; }
    .art-h1 { font-size: clamp(2.6rem, 11vw, 3.4rem); }
    .art-lead { margin-top: 18px; }
    .art-cta h2 { font-size: clamp(2.5rem, 12vw, 3.5rem); }
    .art-foot-in { flex-direction: column; align-items: flex-start; gap: 0; }
  }
`

function Frame({ folio, note, children }: { folio: string; note: string; children: ReactNode }) {
  return (
    <div className="art">
      <style>{STYLES}</style>
      <a className="art-skip" href="#content">Skip to the page</a>
      <header>
        <div className="art-wrap art-head-in">
          <Link className="art-mark" href="/">Alexander Grant</Link>
          <WhatsAppLink className="art-call art-call-wa">WhatsApp<span className="max-[400px]:hidden">&nbsp;me</span></WhatsAppLink>
          <Link className="art-call" href="/book">Book a call</Link>
        </div>
      </header>
      <main id="content" className="art-main">
        <div className="art-wrap">
          <p className="art-folio"><span>{folio}</span><span>{note}</span></p>
        </div>
        {children}
      </main>
      <footer className="art-foot">
        <div className="art-wrap art-foot-in">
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

/** One article: heading, body, the call to action and links on to the landing pages it supports. */
export function ArticleShell({ article, related, children }: { article: Article; related: { href: string; label: string }[]; children: ReactNode }) {
  const url = articleUrl(article)
  const author = { '@type': 'Person', name: 'Alexander Grant', url: SITE_URL }
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.title,
      description: article.description,
      image: `${SITE_URL}${article.image}`,
      datePublished: article.published,
      dateModified: article.modified,
      author,
      publisher: author,
      mainEntityOfPage: url,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Articles', item: `${SITE_URL}/articles` },
        { '@type': 'ListItem', position: 3, name: article.title, item: url },
      ],
    },
  ]
  const others = ARTICLES.filter(a => a.slug !== article.slug)
  return (
    <Frame folio="Articles" note="Alexander Grant, New York">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="art-wrap">
        <div className="art-top">
          <h1 className="art-h1">{article.title}</h1>
          <p className="art-lead">{article.lead}</p>
          <p className="art-meta">By Alexander Grant, <time dateTime={article.published}>{formatArticleDate(article.published)}</time></p>
        </div>
        <div className="art-body">{children}</div>
      </article>

      <section className="art-cta" aria-labelledby="art-cta-h">
        <div className="art-wrap art-cta-in">
          <h2 id="art-cta-h">Want to talk it through?</h2>
          <div>
            <p>Book a free {CALL_MINUTES} minute call. Tell me how the business runs today and I’ll tell you honestly whether I can help.</p>
            <div className="art-actions">
              <Link className="art-button" href="/book">Book a {CALL_MINUTES} minute call</Link>
              <WhatsAppLink className="art-quiet">Message me on WhatsApp</WhatsAppLink>
            </div>
          </div>
        </div>
      </section>

      <nav className="art-more" aria-labelledby="art-more-h">
        <div className="art-wrap art-more-in">
          <h2 id="art-more-h">Related</h2>
          <ul>
            {related.map(r => <li key={r.href}><Link className="art-textlink" href={r.href}>{r.label}</Link></li>)}
            {others.map(a => <li key={a.slug}><Link className="art-textlink" href={`/articles/${a.slug}`}>{a.title}</Link></li>)}
            <li><Link className="art-textlink" href="/articles">All articles</Link></li>
          </ul>
        </div>
      </nav>
    </Frame>
  )
}

/** The index at /articles. */
export function ArticleIndex() {
  return (
    <Frame folio="Articles" note="Alexander Grant, New York">
      <div className="art-wrap">
        <div className="art-top">
          <h1 className="art-h1">Articles</h1>
          <p className="art-lead">Write-ups from client work: what I did, what broke and what I’d do again. Written for the owners of studios and shops, not for developers.</p>
        </div>
        <div className="art-index">
          <ul className="art-list">
            {ARTICLES.map(a => (
              <li key={a.slug}>
                <h2><Link href={`/articles/${a.slug}`}>{a.title}</Link></h2>
                <p className="art-list-lead">{a.lead}</p>
                <p className="art-meta"><time dateTime={a.published}>{formatArticleDate(a.published)}</time></p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Frame>
  )
}
