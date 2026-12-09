import { LandingPage, landingMetadata, landingViewport, type LandingContent } from '@/components/landing/LandingPage'
import { PLAYDAY, TRNZK } from '@/components/landing/proofs'

const content: LandingContent = {
  path: '/custom-booking-software-for-studios',
  crumb: 'Class booking software for studios',
  title: 'Art Class Booking Software, Made to Measure | Alex Grant',
  description: 'Class booking and scheduling software built around how your art, dance or drama studio already runs. Custom-built, not a subscription. Live at Playday, 8 studios.',
  h1: 'Art class booking software, built around how your studio runs',
  lead: 'You know how your studio runs. The booking app doesn’t, so you patch around it with spreadsheets and late emails. I build a booking and scheduling system for one studio at a time, to fit the way you already work. It isn’t an app you sign up for today.',
  before: [
    {
      heading: 'Ready-made, or made to measure?',
      body: [
        'If a ready-made booking app fits your classes, use it. It costs less and you can be live this week. I’ll tell you on the call if that’s you.',
        'Made to measure is for when it has stopped fitting:',
      ],
      bullets: [
        'Your terms, deposits or payment plans don’t fit the booking form, so you work around it.',
        'Spreadsheets and extra apps are holding it together.',
        'Parents email you to change a booking, because they can’t do it themselves.',
        'You run more than one location and nothing joins them up.',
      ],
    },
    {
      heading: 'What a class booking system takes off your hands',
      body: ['All of this is running for a client today.'],
      bullets: [
        'Class and term bookings, with a waitlist when a session fills.',
        'Class scheduling on one calendar, across every studio.',
        'Camps, birthday parties, class packs and memberships in the same place.',
        'Deposits, payment plans and invoices that look after themselves.',
        'Parents add their own children and manage their own bookings.',
      ],
      more: { href: '/articles/birthday-party-booking-system-for-studios', label: 'How birthday party bookings work on it: holding dates, deposits and follow-up' },
    },
  ],
  proofHeading: 'Two class businesses running on it',
  proofs: [PLAYDAY, TRNZK],
  after: [
    {
      heading: 'Art, dance, drama and other classes',
      body: [
        'It runs today for a group of children’s art studios and a sewing school.',
        'The same parts fit a dance school, drama and performing arts classes or a pottery studio. I haven’t built for those yet, so on the call I’ll tell you plainly what carries over and what would be new.',
      ],
    },
    {
      heading: 'How it works',
      steps: [
        ['A 15 minute call.', 'You tell me where it hurts. If a ready-made tool would do the job, I’ll say so.'],
        ['I look at how you work now.', 'The forms, the spreadsheets, the emails, and who does what.'],
        ['I build it and you move over in stages.', 'One part of the business first, then the rest once it’s working. I stay on to change it as you change.'],
      ],
    },
  ],
  related: [
    { href: '/wix-booking-alternative', label: 'Outgrown Wix Bookings?' },
    { href: '/dance-studio-software', label: 'Software for dance studios' },
    { href: '/gymnastics-club-software', label: 'Software for gymnastics clubs and kids programs' },
    { href: '/custom-software-for-small-business', label: 'Custom software for small business' },
    { href: '/shopify-marketing-for-independent-stores', label: 'Shopify SEO, ads and email' },
  ],
}

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
