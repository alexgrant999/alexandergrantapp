import Link from 'next/link'
import type { Metadata, Viewport } from 'next'
import { Suspense } from 'react'
import { CALL_MINUTES } from '@/lib/services/booking'
import { BookingFlow } from '@/components/booking/BookingFlow'
import { BookingFlowStyles } from '@/components/booking/BookingStyles'
import { WhatsAppLink } from '@/components/booking/ContactLinks'
import { EnquiryForm } from '@/components/EnquiryForm'
import { FirstJobBox, JobLink } from './FirstJobBox'
import { stripInline } from './inline'
import { LandingFrame, LandingView, publicRenderers } from './LandingView'
import { LandingVideo } from './LandingVideo'
import { landingVideoSlug } from './videos'
import type { LandingContent, LandingRenderers } from './types'

const SITE_URL = 'https://alexandergrant.app'

export type { LandingContent, Proof, Section, Shot } from './types'

type Query = Record<string, string | string[] | undefined>

// Title and description are plain fields, never marked up, so they go out as written.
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

// Edited content reaches these scripts, so `<` is escaped in both: a `</script>` in a field cannot close the tag.
function jsonLd(data: object) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}

async function HeroVideo({ path, searchParams }: { path: string; searchParams: Promise<Query> }) {
  const { utm_term: searched } = await searchParams
  const slug = landingVideoSlug(path, typeof searched === 'string' ? searched : '')
  return slug ? <LandingVideo slug={slug} /> : null
}

function BookingSection({ path, searchParams }: { path: string; searchParams: Promise<Query> }) {
  return (
    <section className="lp-book" id="book">
      <div className="lp-wrap lp-book-in">
        <div className="lp-book-intro">
          <h2 className="lp-h2">Book a {CALL_MINUTES} minute call</h2>
          <p>It’s free, and there’s no pitch.<span className="lp-book-more"> Tell me what’s wearing you down and I’ll tell you honestly whether I can help.</span></p>
        </div>
        <div className="lp-book-flow">
          <Suspense
            fallback={
              <div className="bk-flow">
                <BookingFlowStyles />
                <h3 className="bk-h2">Pick a day and time</h3>
                <p className="bk-copy" role="status">Finding open times…</p>
              </div>
            }
          >
            <BookingFlow searchParams={searchParams} basePath={path} headingLevel={3} anchor="#book" standalone lazy enquiryHref="#ask" />
          </Suspense>
        </div>
        <div className="lp-book-alt">
          <p>Rather write? <WhatsAppLink>Message me on WhatsApp</WhatsAppLink>, or ask by email below.</p>
          <p>Times not showing? <Link href={`/book?source=${encodeURIComponent(path)}`} prefetch={false}>Use the booking page</Link></p>
        </div>
        <div className="lp-ask" id="ask">
          <h3 className="lp-ask-head">Or ask me by email</h3>
          <EnquiryForm source="landing" />
        </div>
      </div>
    </section>
  )
}

/**
 * One search landing page: the case in plain text, real client figures, and the booking flow at the foot.
 * The markup lives in LandingView, which the page editor draws too; this adds the structured data and the live booking flow.
 *
 * The page never waits on the calendar. The flow is `lazy`: a first visit renders a gate with no
 * slot lookup, and the times load when the visitor reaches the section. Once the query carries a
 * time zone or a step the flow does look slots up, inside Suspense, so the rest of the page is
 * already on screen. The other ways to reach Alex are plain markup and always there: in the left
 * column on a wide screen, under the calendar on a narrow one.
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
    mainEntity: questions.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: stripInline(a) } })),
  }
  const hasFirstJob = content.path === '/ai-consulting-for-small-business'
  // With the plan box on the page, the first list is jobs to pick from.
  const field: LandingRenderers['field'] = (path, value, kind) =>
    hasFirstJob && /^before\.0\.bullets\.\d+$/.test(path) ? <JobLink job={stripInline(value)} /> : publicRenderers.field(path, value, kind)
  return (
    <LandingFrame
      structuredData={
        <>
          {jsonLd(breadcrumb)}
          {faq && jsonLd(faq)}
        </>
      }
    >
      <LandingView
        content={content}
        callMinutes={CALL_MINUTES}
        video={landingVideoSlug(content.path) && <Suspense fallback={<div className="lp-video"><div className="lp-video-frame" /><p className="lp-video-caption" /></div>}><HeroVideo path={content.path} searchParams={searchParams} /></Suspense>}
        firstJob={hasFirstJob ? <FirstJobBox /> : undefined}
        render={{ ...publicRenderers, field, booking: () => <BookingSection path={content.path} searchParams={searchParams} /> }}
      />
    </LandingFrame>
  )
}
