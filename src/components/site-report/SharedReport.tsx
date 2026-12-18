'use client'
import Link from 'next/link'
import type { SiteReport } from '@/lib/validators/site-report'
import { WhatsAppLink } from '@/components/booking/ContactLinks'
import { ReportView } from './ReportView'

/** A saved report on its own page, with the two ways on from it: the call, or a report of the reader's own. */
export function SharedReport({ report, reportRef, callMinutes }: { report: SiteReport; reportRef: string; callMinutes: number }) {
  return (
    <>
      <div className="rp-wrap rp-page [&_.rp-report]:mt-10 print:[&_.rp-report]:mt-0">
        <h1 className="sr-only">Website report for {report.host}</h1>
        <ReportView report={report} callMinutes={callMinutes} />
      </div>
      <section className="rp-next" aria-labelledby="rp-next-h">
        <div className="rp-wrap rp-next-in">
          <h2 id="rp-next-h" className="rp-next-h">I can fix it for you.</h2>
          <div>
            <p className="rp-next-copy">
              Book a free {callMinutes} minute call. I’ll have this report open, and I’ll tell you what I’d fix first, and whether you need me for it.
            </p>
            <div className="rp-actions">
              <Link className="rp-button" href={`/book?source=site-report&report=${encodeURIComponent(reportRef)}`}>Talk this fix through with me</Link>
              <WhatsAppLink className="rp-quiet">Message me on WhatsApp</WhatsAppLink>
            </div>
            <p className="rp-tools">
              <Link className="rp-textbutton" href="/site-report">Get a report on another website</Link>
            </p>
          </div>
        </div>
      </section>
    </>
  )
}
