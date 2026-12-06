import { LandingPage, landingMetadata, landingViewport, type LandingContent } from '@/components/landing/LandingPage'
import { PLAYDAY, TRNZK } from '@/components/landing/proofs'

const content: LandingContent = {
  path: '/custom-booking-software-for-studios',
  crumb: 'Class booking software for studios',
  title: 'Art Class Booking Software, Made to Measure | Alex Grant',
  description: 'Class booking and scheduling software built around how your art, dance or drama studio already runs. Custom-built, not a subscription. Live at Playday, 8 studios.',
  h1: 'Art class booking software, built around how your studio runs',
  lead: 'A booking and scheduling system for art studios and other class businesses, custom-built for one studio at a time. It isn’t a subscription app you can sign up for today. It’s for studios whose way of working no longer fits one.',
  before: [
    {
      heading: 'Ready-made, or made to measure?',
      body: [
        'A ready-made booking product is the right answer when your classes are simple and your process already fits its forms. It costs less to start and you can be live this week. If that’s you, I’ll tell you on the call.',
        'Made to measure makes sense when:',
      ],
      bullets: [
        'Your terms, deposits or payment plans don’t fit the product’s booking form.',
        'You’ve added apps and spreadsheets around it to cover what it can’t do.',
        'You want families to manage their own bookings instead of emailing you.',
        'You run more than one location and need them in one place.',
      ],
    },
    {
      heading: 'What a class booking system can include',
      body: ['Everything below is running for a client today.'],
      bullets: [
        'Class and term bookings, with class caps and a waitlist when a session fills.',
        'Class scheduling on one calendar, with teachers and capacity per session.',
        'Camps, birthday parties, class packs and memberships.',
        'Deposits, payment plans and card payments.',
        'Invoicing.',
        'Automated follow-up after a booking.',
        'Family accounts, where parents add their own children.',
        'Several studios on one system.',
      ],
    },
  ],
  proofHeading: 'Two class businesses running on it',
  proofs: [PLAYDAY, TRNZK],
  after: [
    {
      heading: 'Art, dance, drama and other classes',
      body: [
        'It runs today for a group of children’s art studios and a sewing school.',
        'The same parts fit a dance school, drama and performing arts classes or a pottery studio: terms, capped classes, and families booking for their children. I haven’t built for those yet, so on the call I’ll tell you plainly what carries over and what would be new.',
      ],
    },
    {
      heading: 'How it works',
      steps: [
        ['A 15 minute call.', 'You tell me how things work today and where it hurts. If a ready-made tool would do the job, I’ll say so.'],
        ['I look at how you work now.', 'The forms, the spreadsheets, the emails, and who does what.'],
        ['I build it and you move over in stages.', 'One part of the business first, then the rest once it’s working. I stay on to change it as you change.'],
      ],
    },
  ],
  related: [
    { href: '/wix-booking-alternative', label: 'Outgrown Wix Bookings?' },
    { href: '/custom-software-for-small-business', label: 'Custom software for small business' },
    { href: '/shopify-marketing-for-independent-stores', label: 'Shopify SEO, ads and email' },
  ],
}

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
