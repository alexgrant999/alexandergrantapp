import Link from 'next/link'
import type { Ref } from 'react'
import { AREA_LABELS, SEVERITY_LABELS, type SiteReport } from '@/lib/validators/site-report'

/** One report. The model's strings are rendered as plain text and never linked. Only the setup section links, to fixed pages the server chose. */
export function ReportView({
  report,
  headingRef,
  callMinutes,
  onAgain,
  onEmailCopy,
  permalink,
}: {
  report: SiteReport
  headingRef?: Ref<HTMLHeadingElement>
  callMinutes: number
  /** Left out where there is no form to go back to, such as the dashboard. */
  onAgain?: () => void
  /** Takes the visitor to the email form. Left out where there is none, or once the report has been sent. */
  onEmailCopy?: () => void
  /** The report's own page, for the visitor to keep or pass on. Left out on that page itself, and when the run was not saved. */
  permalink?: string
}) {
  const checked = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(report.fetchedAt))
  const count = report.findings.length
  return (
    <article className="rp-report" aria-labelledby="rp-report-h">
      <p className="rp-print">Alexander Grant, a report on your website</p>
      <h2 id="rp-report-h" ref={headingRef} tabIndex={-1} className="rp-report-h">
        <span className="rp-host">{report.host}</span>
        {/* On the report's own page the server writes the date in its locale and the browser keeps it. */}
        <span className="rp-date">Checked <time dateTime={report.fetchedAt} suppressHydrationWarning>{checked}</time></span>
      </h2>

      <div className="rp-top">
        <div>
          <p className="rp-summary">{report.summary}</p>
          <p className="rp-read">The page it read: {report.url}</p>
          {onEmailCopy && (
            <p className="rp-copy">
              <button type="button" className="rp-textbutton" onClick={onEmailCopy}>Email me a copy</button>
            </p>
          )}
          {report.screenshot && (
            <figure className="rp-shot">
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URI, nothing for next/image to optimise */}
              <img src={report.screenshot} alt={`The top of ${report.host} as a phone shows it`} />
              <figcaption>How your page opens on a phone.</figcaption>
            </figure>
          )}
          {report.firstImpression && (
            <section className="rp-impression" aria-labelledby="rp-impression-h">
              <h3 id="rp-impression-h">First impression on a phone</h3>
              <p>{report.firstImpression}</p>
            </section>
          )}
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
                <span className={`rp-sev is-${f.severity}`}>{SEVERITY_LABELS[f.severity]}</span>
                <span className="sr-only">, </span>
                <span className="rp-area">{AREA_LABELS[f.area]}</span>
              </p>
              <div className="rp-finding-detail">
                <p>{f.detail}</p>
                <p className="rp-fix"><strong>What to do.</strong> {f.fix}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {report.working.length > 0 && (
        <section className="rp-setup" aria-labelledby="rp-working-h">
          <div className="rp-found-head">
            <h3 id="rp-working-h">What’s already working</h3>
            <p>Keep these</p>
          </div>
          <ul className="rp-working">
            {report.working.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      {report.suggested && (
        <section className="rp-help" aria-labelledby="rp-words-h">
          <div className="rp-found-head">
            <h3 id="rp-words-h">Words you could use</h3>
            <p>Written from what this page says</p>
          </div>
          <ul className="rp-helps">
            <li className="rp-helpitem">
              <h4 className="rp-help-title">Page title</h4>
              <p className="rp-help-detail">{report.suggested.title}</p>
            </li>
            <li className="rp-helpitem">
              <h4 className="rp-help-title">Text under your link on Google</h4>
              <p className="rp-help-detail">{report.suggested.description}</p>
            </li>
          </ul>
        </section>
      )}

      {report.setup.checks.length > 0 && (
        <section className="rp-setup" aria-labelledby="rp-setup-h">
          <div className="rp-found-head">
            <h3 id="rp-setup-h">What your site is running</h3>
            <p>Read from this page only</p>
          </div>
          <ul className="rp-checks">
            {report.setup.checks.map(c => (
              <li key={c.name} className={c.found ? 'is-found' : undefined}>
                <span>{c.name}</span>
                <span className="rp-check-state">{c.found ? 'Found' : 'Not found on this page'}</span>
              </li>
            ))}
            {report.setup.also.length > 0 && (
              <li className="is-found">
                <span>Also in use</span>
                <span className="rp-check-state">{report.setup.also.join(', ')}</span>
              </li>
            )}
          </ul>
          <p className="rp-setup-note">
            {report.setup.viaTagManager
              ? 'Your page uses Google Tag Manager, which can load tags I cannot see from outside, so “not found” may only mean hidden.'
              : 'Some tags load in ways a reader like this cannot see, and Search Console can be set up without leaving a mark, so “not found” is not proof.'}
          </p>
        </section>
      )}

      {report.setup.help.length > 0 && (
        <section className="rp-help" aria-labelledby="rp-help-h">
          <div className="rp-found-head">
            <h3 id="rp-help-h">Where I could help</h3>
            <p>From what this page shows</p>
          </div>
          <ul className="rp-helps">
            {report.setup.help.map(h => (
              <li key={h.title} className="rp-helpitem">
                <h4 className="rp-help-title">{h.title}</h4>
                <div>
                  <p className="rp-help-detail">{h.detail}</p>
                  <p className="rp-help-link"><Link href={h.href}>{h.href.startsWith('/book') ? `Book a free ${callMinutes} minute call` : 'See how that works'}</Link></p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="rp-tools">
        <button type="button" className="rp-textbutton" onClick={() => window.print()}>Print or save</button>
        {permalink && <Link className="rp-textbutton" href={permalink}>Link to this report</Link>}
        {onAgain && <button type="button" className="rp-textbutton" onClick={onAgain}>Read another page</button>}
      </div>
      <p className="rp-print rp-print-foot">From alexandergrant.app/site-report. To talk it through, book a free {callMinutes} minute call at alexandergrant.app/book.</p>
    </article>
  )
}
