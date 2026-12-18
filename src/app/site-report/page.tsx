import Link from 'next/link'
import type { Metadata } from 'next'
import { CALL_MINUTES } from '@/lib/services/booking'
import { WhatsAppLink } from '@/components/booking/ContactLinks'
import { SiteReport } from '@/components/site-report/SiteReport'
import { SiteReportStyles } from '@/components/site-report/SiteReportStyles'

const SITE_URL = 'https://alexandergrant.app'
const PAGE_URL = `${SITE_URL}/site-report`
const TITLE = 'Free Website Report for Shops and Studios | Alexander Grant'
const DESCRIPTION = 'Type in your website’s address and in about a minute read a detailed report in plain English on what the page tells Google and a first-time visitor, and what to fix first. Free.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PAGE_URL },
  openGraph: { title: TITLE, description: DESCRIPTION, url: PAGE_URL, type: 'website', images: [`${SITE_URL}/images/home/hero.jpg`] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
}

const BREADCRUMB = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
    { '@type': 'ListItem', position: 2, name: 'Website report', item: PAGE_URL },
  ],
}

/** A free one page website report: the visitor gives an address, an agent reads the page and writes it up, then the call. */
export default function SiteReportPage() {
  return (
    <div className="rp">
      <SiteReportStyles />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB) }} />
      <a className="rp-skip" href="#content">Skip to the page</a>
      <header className="rp-head">
        <div className="rp-wrap rp-head-in">
          <Link className="rp-mark" href="/">Alexander Grant</Link>
          <nav className="rp-nav" aria-label="Main navigation">
            <Link className="rp-nav-link" href="/">See my work</Link>
          </nav>
          <WhatsAppLink className="rp-call rp-call-wa">WhatsApp<span className="max-[400px]:hidden">&nbsp;me</span></WhatsAppLink>
          <Link className="rp-call" href="/book?source=site-report">Book a call</Link>
        </div>
      </header>
      <main id="content" className="rp-main">
        <SiteReport
          callMinutes={CALL_MINUTES}
          intro={
            <>
              <h1 className="rp-h1">A free report on your website.</h1>
              <p className="rp-intro">
                Type in your website’s address. An AI agent I built reads what the page tells Google and a first-time visitor, then says in plain English what to fix first.
              </p>
            </>
          }
          aside={
            <section aria-labelledby="rp-looks-h">
              <h2 id="rp-looks-h" className="rp-aside-h">What it looks at</h2>
              <dl className="rp-areas">
                <div><dt>Search</dt><dd>Whether your title, description and headings tell Google what you sell, and where.</dd></div>
                <div><dt>Getting the booking or sale</dt><dd>Whether the page has a clear link to book or buy, and what it says.</dd></div>
                <div><dt>Speed</dt><dd>How fast your server answers, and how much the page asks a browser to load.</dd></div>
                <div><dt>Trust</dt><dd>Prices, reviews, a real name and address. What a stranger checks before they pay.</dd></div>
              </dl>
            </section>
          }
        />
      </main>
      <footer className="rp-foot">
        <div className="rp-wrap rp-foot-in">
          <span>Alexander Grant</span>
          <span>New York, working internationally</span>
          <a className="rp-foot-email" href="mailto:alexandergrantapp@gmail.com">
            alexandergrantapp@gmail.com
          </a>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </footer>
    </div>
  )
}
