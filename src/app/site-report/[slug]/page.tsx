import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { CALL_MINUTES } from '@/lib/services/booking'
import { getSharedReport } from '@/lib/services/leads'
import { WhatsAppLink } from '@/components/booking/ContactLinks'
import { SharedReport } from '@/components/site-report/SharedReport'
import { SiteReportStyles } from '@/components/site-report/SiteReportStyles'

type Props = { params: Promise<{ slug: string }> }

const load = cache(getSharedReport)

// Reached only by its link: a report is about someone's own site, so it stays out of search.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const report = (await load((await params).slug))?.report
  return {
    title: report ? `Website report: ${report.host} | Alexander Grant` : 'Website report | Alexander Grant',
    robots: { index: false, follow: false },
  }
}

/** One saved site report at an address named after the site that keeps working, for the visitor to come back to or pass on. */
export default async function SharedReportPage({ params }: Props) {
  const saved = await load((await params).slug)
  if (!saved) notFound()
  const { ref, report } = saved
  const bookHref = `/book?source=site-report&report=${encodeURIComponent(ref)}`

  return (
    <div className="rp">
      <SiteReportStyles />
      <a className="rp-skip" href="#content">Skip to the report</a>
      <header className="rp-head">
        <div className="rp-wrap rp-head-in">
          <Link className="rp-mark" href="/">Alexander Grant</Link>
          <nav className="rp-nav" aria-label="Main navigation">
            <Link className="rp-nav-link" href="/site-report">Free website report</Link>
          </nav>
          <WhatsAppLink className="rp-call rp-call-wa">WhatsApp<span className="max-[400px]:hidden">&nbsp;me</span></WhatsAppLink>
          <Link className="rp-call" href={bookHref}>Book a call</Link>
        </div>
      </header>
      <main id="content" className="rp-main">
        <SharedReport report={report} reportRef={ref} callMinutes={CALL_MINUTES} />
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
