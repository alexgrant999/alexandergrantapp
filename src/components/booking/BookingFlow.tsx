import Link from 'next/link'
import type { ReactNode } from 'react'
import { CALL_MINUTES, VISITOR_FALLBACK_TIMEZONE, getAvailableSlots, getBookingReport, type Availability } from '@/lib/services/booking'
import { smsRemindersEnabled } from '@/lib/services/booking-reminders'
import { ATTRIBUTION_KEYS, readReportRef } from '@/lib/validators/booking'
import { EnquiryForm } from '@/components/EnquiryForm'
import { BookingGate } from './BookingGate'
import { BookingFlowStyles } from './BookingStyles'
import { BookingSummary } from './BookingSummary'
import { BookForm } from './BookForm'
import { WhatsAppLink } from './ContactLinks'
import { CalendarPicker } from './CalendarPicker'
import { PickerTracking } from './PickerTracking'
import { SoonestTimes } from './SoonestTimes'
import { StepHeading } from './StepHeading'
import { TimezonePicker } from './TimezonePicker'
import { VisitorTimezone } from './VisitorTimezone'
import { firstParam, formatDayLong, formatDayShort, formatTime, formatWeekday, isIanaZone, resolveSteps, soonestSlots, zoneDate } from './format'

type Query = Record<string, string | string[] | undefined>

/**
 * The day, time and details steps for booking a call, as one piece that any page can hold:
 * /book wraps it in BookingShell, and an ad landing page can drop it into a section.
 *
 * Every step is a plain link back to `basePath` carrying the choices in the query string
 * (?day=, ?startsAt=, ?tz=) along with any ad click ids and UTM tags the visitor arrived
 * with, so those survive to the form's hidden fields. Days and times are on the visitor's
 * clock (?tz=, set once by VisitorTimezone), not Alex's.
 *
 * `standalone` adds the flow's own styles, for a page that does not use BookingShell.
 * `headingLevel` 3 fits the flow under a landing page's own h2.
 *
 * `lazy` is for a page that holds the flow lower down: until the visitor has a time zone or
 * a step in the query, no slots are looked up and BookingGate stands in for the picker. The
 * gate sets ?tz= when the visitor reaches it, so VisitorTimezone is left out there.
 *
 * A calendar that cannot be read is its own state, never an empty list of times: no time is
 * offered that could not be checked, and the visitor is given the email route instead. A
 * failed lookup of any kind lands in that same state, so it never takes the host page down.
 */
export async function BookingFlow({
  searchParams,
  basePath = '/book',
  headingLevel = 2,
  standalone = false,
  anchor = '',
  lazy = false,
  enquiryHref,
}: {
  searchParams: Query | Promise<Query>
  basePath?: string
  headingLevel?: 2 | 3
  standalone?: boolean
  /** Hash added to every step link, so a page that holds the flow lower down returns to it. */
  anchor?: string
  lazy?: boolean
  /** Where the host page already has the "ask by email" form. The no-times states link there instead of adding a second form. */
  enquiryHref?: string
}) {
  const query = await searchParams
  const tzParam = firstParam(query.tz)
  const tz = tzParam && isIanaZone(tzParam) ? tzParam : null
  const zone = tz ?? VISITOR_FALLBACK_TIMEZONE

  const attribution: Record<string, string> = {}
  for (const key of ATTRIBUTION_KEYS) {
    const value = firstParam(query[key])?.trim()
    if (value && value.length <= 200) attribution[key] = value
  }
  // On a landing page the page itself is the source. On /book, an explicit ?source= wins, then the campaign tag.
  const sourceParam = firstParam(query.source)?.trim().slice(0, 100)
  const source = basePath !== '/book' ? basePath.slice(0, 100) : sourceParam || (attribution.utm_campaign ?? '').slice(0, 100)
  // The site report the visitor came from. A value that is not shaped like a report id is dropped here.
  const report = readReportRef(firstParam(query.report))

  const href = (step: { day?: string; startsAt?: string }) => {
    const search = new URLSearchParams(attribution)
    if (tz) search.set('tz', tz)
    if (sourceParam) search.set('source', sourceParam)
    if (report) search.set('report', report)
    if (step.day) search.set('day', step.day)
    if (step.startsAt) search.set('startsAt', step.startsAt)
    const qs = search.toString()
    return (qs ? `${basePath}?${qs}` : basePath) + anchor
  }

  const dayParam = firstParam(query.day)
  const startsAtParam = firstParam(query.startsAt)
  const waiting = lazy && !tz && !dayParam && !startsAtParam

  let availability: Availability = { ok: true, slots: [] }
  if (!waiting) {
    try {
      availability = await getAvailableSlots()
    } catch (err) {
      console.error('[booking] slot lookup failed', err)
      availability = { ok: false }
    }
  }

  const { days, day, selected } = resolveSteps(availability.ok ? availability.slots : [], zone, dayParam, startsAtParam)
  const step = selected ? 2 : 1
  const back = selected && day ? { href: href({ day: day.date }), label: 'Back to times' } : null
  // Choosing another day keeps the heading where it is. The details step is keyed on the chosen time alone: a time zone change can move its date, and must not pull focus off the Change control.
  const stepKey = selected ? `2:${selected.startsAt}` : '1'

  const email = <a className="bk-textlink" href="mailto:alexandergrantapp@gmail.com?subject=A%2015%20minute%20call" style={{ overflowWrap: 'anywhere' }}>alexandergrantapp@gmail.com</a>
  const enquiry = (formSource: string) =>
    enquiryHref ? <p className="bk-copy"><a className="bk-textlink" href={enquiryHref}>Ask me by email</a></p> : <EnquiryForm source={formSource} className="mt-7 max-w-[52ch]" />

  const frame = (children: ReactNode, nav = true) => (
    <div className="bk-flow">
      {standalone && <BookingFlowStyles />}
      {!lazy && <VisitorTimezone current={tz} />}
      {nav && (
        <div className="bk-flow-nav">
          <p className="bk-flow-step">Step {step} of 2</p>
          {back && <Link className="bk-textlink" href={back.href} prefetch={false} scroll={false}>{back.label}</Link>}
        </div>
      )}
      {children}
    </div>
  )

  if (waiting) {
    const search = new URLSearchParams(attribution)
    search.set('source', source)
    if (report) search.set('report', report)
    return frame(<BookingGate fallbackZone={VISITOR_FALLBACK_TIMEZONE} bookHref={`/book?${search.toString()}`} level={headingLevel} />, false)
  }

  if (!availability.ok) {
    return frame(
      <>
        <StepHeading level={headingLevel}>I can’t show you times right now.</StepHeading>
        <p className="bk-copy">I can’t check my calendar at the moment, and I won’t offer you a time I might not have. Try again in a minute. Or leave your email and a line about what you need, and I’ll reply with a time to talk.</p>
        {enquiry('book-unavailable')}
        <div className="bk-actions">
          <Link className="bk-textlink" href={href({ day: dayParam, startsAt: startsAtParam })} prefetch={false} scroll={false}>Try again</Link>
          <WhatsAppLink className="bk-textlink">Message me on WhatsApp</WhatsAppLink>
          {email}
        </div>
      </>,
      false,
    )
  }

  if (days.length === 0) {
    return frame(
      <>
        <StepHeading level={headingLevel}>No times are open right now.</StepHeading>
        <p className="bk-copy">My calendar is full for the next couple of weeks. Leave your email, tell me what you sell and what isn’t working, and I’ll reply with a time to talk.</p>
        {enquiry('book-empty')}
        <div className="bk-actions">
          <WhatsAppLink className="bk-textlink">Message me on WhatsApp</WhatsAppLink>
          {email}
        </div>
      </>,
      false,
    )
  }

  if (!selected) {
    const shown = day ?? days[0]
    return frame(
      <>
        <StepHeading key={stepKey} level={headingLevel}>Pick a day and time</StepHeading>
        <TimezonePicker current={zone} />
        <PickerTracking>
          <SoonestTimes level={headingLevel} times={soonestSlots(days, zone).map(s => ({ href: href(s), day: formatDayShort(s.startsAt, zone), time: formatTime(s.startsAt, zone) }))} />
          <CalendarPicker
            keepScroll
            level={headingLevel}
            days={days.map(d => ({ date: d.date, href: href({ day: d.date }), label: formatDayLong(d.slots[0].startsAt, zone), count: d.slots.length }))}
            selected={shown.date}
            today={zoneDate(new Date(), zone)}
            dayLabel={formatDayLong(shown.slots[0].startsAt, zone)}
            slots={shown.slots.map(s => ({ href: href({ day: shown.date, startsAt: s.startsAt }), label: formatTime(s.startsAt, zone) }))}
          />
        </PickerTracking>
      </>,
    )
  }

  const dayLong = formatDayLong(selected.startsAt, zone)
  const time = formatTime(selected.startsAt, zone)
  // Only to fill in the business field. bookCall looks the run up again before it stores anything.
  const reportRun = report ? await getBookingReport(report).catch(() => null) : null
  return frame(
    <>
      <BookingSummary rows={[{ label: 'Day', value: dayLong }, { label: 'Time', value: time }, { label: 'Length', value: `${CALL_MINUTES} minutes` }]} />
      <TimezonePicker current={zone} />
      <div style={{ marginTop: 32 }}>
        <StepHeading key={stepKey} level={headingLevel}>Your details</StepHeading>
      </div>
      <BookForm
        startsAt={selected.startsAt}
        timezone={zone}
        source={source}
        attribution={attribution}
        startedAt={Date.now()}
        submitLabel={`Book ${formatWeekday(selected.startsAt, zone)} at ${time}`}
        chooseTimeHref={href({ day: zoneDate(selected.startsAt, zone) })}
        smsEnabled={smsRemindersEnabled()}
        report={report ?? ''}
        businessPrefill={reportRun?.host?.slice(0, 120) ?? ''}
      />
    </>,
  )
}
