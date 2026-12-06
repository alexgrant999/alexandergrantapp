import type { Ref } from 'react'
import type { ReportArea, ReportFinding, SiteReport } from '@/lib/validators/site-report'

const AREA: Record<ReportArea, string> = {
  search: 'Search',
  conversion: 'Getting the booking or sale',
  speed: 'Speed',
  trust: 'Trust',
}

// Said in words a shop owner would use, so nothing rests on colour or weight alone.
const SEVERITY: Record<ReportFinding['severity'], string> = {
  high: 'Fix soon',
  medium: 'Worth doing',
  low: 'When you can',
}

/** One report. Every string came from the model by way of the server, so it is rendered as plain text and never linked. */
export function ReportView({
  report,
  headingRef,
  callMinutes,
  onAgain,
}: {
  report: SiteReport
  headingRef: Ref<HTMLHeadingElement>
  callMinutes: number
  onAgain: () => void
}) {
  const checked = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(report.fetchedAt))
  const count = report.findings.length
  return (
    <article className="rp-report" aria-labelledby="rp-report-h">
      <p className="rp-print">Alexander Grant, a report on your website</p>
      <h2 id="rp-report-h" ref={headingRef} tabIndex={-1} className="rp-report-h">
        <span className="rp-host">{report.host}</span>
        <span className="rp-date">Checked <time dateTime={report.fetchedAt}>{checked}</time></span>
      </h2>

      <div className="rp-top">
        <div>
          <p className="rp-summary">{report.summary}</p>
          <p className="rp-read">The page it read: {report.url}</p>
        </div>
        <section className="rp-first" aria-labelledby="rp-first-h">
          <h3 id="rp-first-h" className="rp-first-label">Do this first</h3>
          <p className="rp-first-text">{report.firstFix}</p>
        </section>
      </div>

      <section aria-labelledby="rp-found-h">
        <div className="rp-found-head">
          <h3 id="rp-found-h">What it found</h3>
          <p>{count} {count === 1 ? 'note' : 'notes'}, the most pressing first</p>
        </div>
        <ol className="rp-findings">
          {report.findings.map((f, i) => (
            <li key={i} className="rp-finding">
              <h4 className="rp-finding-title">{f.title}</h4>
              <p className="rp-tag">
                <span className={`rp-sev is-${f.severity}`}>{SEVERITY[f.severity]}</span>
                <span className="sr-only">, </span>
                <span className="rp-area">{AREA[f.area]}</span>
              </p>
              <p className="rp-finding-detail">{f.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="rp-tools">
        <button type="button" className="rp-textbutton" onClick={() => window.print()}>Print or save</button>
        <button type="button" className="rp-textbutton" onClick={onAgain}>Read another page</button>
      </div>
      <p className="rp-print rp-print-foot">From alexandergrant.app/site-report. To talk it through, book a free {callMinutes} minute call at alexandergrant.app/book.</p>
    </article>
  )
}
