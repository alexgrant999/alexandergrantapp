'use client'
import { ReportView } from '@/components/site-report/ReportView'
import { SiteReportStyles } from '@/components/site-report/SiteReportStyles'
import type { SiteReport } from '@/lib/validators/site-report'

/** A saved site report, drawn exactly as the visitor saw it. */
export function SavedReport({ report, callMinutes }: { report: SiteReport; callMinutes: number }) {
  return (
    <div className="rp">
      <SiteReportStyles />
      <div className="rp-wrap rp-page [&_.rp-report]:mt-10 print:[&_.rp-report]:mt-0">
        <ReportView report={report} callMinutes={callMinutes} />
      </div>
    </div>
  )
}
