import Link from 'next/link'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { CALL_MINUTES } from '@/lib/services/booking'
import { BookingStyles } from '@/components/booking/BookingStyles'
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

// Reading pages: one column at a comfortable measure, on the same paper and ink as the booking and landing pages.
const STYLES = `
  .art-head { padding:clamp(32px,4.5vw,64px) 0 clamp(28px,3.5vw,44px); }
  .art-h1 { margin:0; max-width:20ch; font:700 clamp(2.25rem,4.2vw,3.75rem)/1.04 'Besley',serif; letter-spacing:-.01em; text-wrap:balance; }
  .art-lead { margin:22px 0 0; max-width:56ch; font-size:clamp(1.125rem,1.4vw,1.3125rem); line-height:1.5; }
  .art-meta { margin:18px 0 0; color:var(--muted); font-variant-numeric:lining-nums tabular-nums; }
  .art-body { max-width:66ch; border-top:1px solid var(--ink); padding-top:clamp(24px,3vw,40px); }
  .art-body h2 { margin:clamp(36px,4.5vw,56px) 0 0; font:600 clamp(1.6rem,2.3vw,2.1rem)/1.12 'Besley',serif; letter-spacing:-.01em; text-wrap:balance; }
  .art-body > h2:first-child { margin-top:0; }
  .art-body h3 { margin:28px 0 0; font:600 1.3125rem/1.25 'Besley',serif; }
  .art-body p { margin:16px 0 0; text-wrap:pretty; }
  .art-body p a, .art-body li a { color:var(--green); font-weight:600; text-decoration:underline; text-underline-offset:4px; text-decoration-thickness:1px; }
  .art-body ul { list-style:none; margin:18px 0 0; padding:0; border-top:1px solid var(--ink); }
  .art-body ul li { padding:12px 0; border-bottom:1px solid var(--line); }
  .art-body .bk-next li { max-width:none; }
  .art-figure { margin:clamp(24px,3vw,36px) 0 0; }
  .art-figure img { display:block; width:100%; height:auto; border:1px solid var(--line); }
  .art-figure figcaption { margin-top:8px; color:var(--muted); }
  .art-cta { max-width:66ch; margin-top:clamp(44px,5.5vw,72px); padding:clamp(24px,3vw,36px) 0; border-top:1px solid var(--ink); border-bottom:3px double var(--ink); }
  .art-cta p { margin:12px 0 0; max-width:52ch; }
  .art-more { max-width:66ch; margin-top:clamp(36px,4.5vw,56px); }
  .art-more ul { list-style:none; margin:8px 0 0; padding:0; }
  .art-more li + li { margin-top:8px; }
  .art-list { list-style:none; margin:0; padding:0; border-top:1px solid var(--ink); max-width:66ch; }
  .art-list li { padding:clamp(22px,2.6vw,32px) 0; border-bottom:1px solid var(--line); }
  .art-list h2 { margin:0; font:600 clamp(1.5rem,2.2vw,2rem)/1.15 'Besley',serif; letter-spacing:-.01em; text-wrap:balance; }
  .art-list h2 a { text-decoration:none; }
  .art-list h2 a:hover { text-decoration:underline; text-decoration-thickness:2px; text-underline-offset:6px; }
  .art-list p { margin:10px 0 0; }
  .art-list .art-meta { margin-top:10px; }
`

function Frame({ folio, note, children }: { folio: string; note: string; children: ReactNode }) {
  return (
    <div className="bk">
      <BookingStyles />
      <style>{STYLES}</style>
      <header className="bk-page bk-top">
        <Link className="bk-mark" href="/">Alexander Grant</Link>
        <Link className="bk-textlink" href="/book">Book a call</Link>
      </header>
      <main id="content" className="bk-page bk-main">
        <p className="bk-folio"><span>{folio}</span><span>{note}</span></p>
        {children}
      </main>
      <footer className="bk-foot">
        <div className="bk-foot-in">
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
      <article>
        <div className="art-head">
          <h1 className="art-h1">{article.title}</h1>
          <p className="art-lead">{article.lead}</p>
          <p className="art-meta">By Alexander Grant, <time dateTime={article.published}>{formatArticleDate(article.published)}</time></p>
        </div>
        <div className="art-body">{children}</div>
      </article>

      <section className="art-cta" aria-labelledby="art-cta-h">
        <h2 id="art-cta-h" className="bk-h2">Want to talk it through?</h2>
        <p>Book a free {CALL_MINUTES} minute call. Tell me how the business runs today and I’ll tell you honestly whether I can help.</p>
        <div className="bk-actions">
          <Link className="bk-button" href="/book">Book a {CALL_MINUTES} minute call</Link>
          <WhatsAppLink className="bk-textlink">Message me on WhatsApp</WhatsAppLink>
        </div>
      </section>

      <nav className="art-more" aria-labelledby="art-more-h">
        <h2 id="art-more-h" className="bk-h3">Related</h2>
        <ul>
          {related.map(r => <li key={r.href}><Link className="bk-textlink" href={r.href}>{r.label}</Link></li>)}
          {others.map(a => <li key={a.slug}><Link className="bk-textlink" href={`/articles/${a.slug}`}>{a.title}</Link></li>)}
          <li><Link className="bk-textlink" href="/articles">All articles</Link></li>
        </ul>
      </nav>
    </Frame>
  )
}

/** The index at /articles. */
export function ArticleIndex() {
  return (
    <Frame folio="Articles" note="Alexander Grant, New York">
      <div className="art-head">
        <h1 className="art-h1">Articles</h1>
        <p className="art-lead">Write-ups from client work: what I did, what broke and what I’d do again. Written for the owners of studios and shops, not for developers.</p>
      </div>
      <ul className="art-list">
        {ARTICLES.map(a => (
          <li key={a.slug}>
            <h2><Link href={`/articles/${a.slug}`}>{a.title}</Link></h2>
            <p>{a.lead}</p>
            <p className="art-meta"><time dateTime={a.published}>{formatArticleDate(a.published)}</time></p>
          </li>
        ))}
      </ul>
    </Frame>
  )
}
