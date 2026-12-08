import { LandingPage, landingMetadata, landingViewport, type LandingContent } from '@/components/landing/LandingPage'
import { PLAYDAY, TRNZK } from '@/components/landing/proofs'

const content: LandingContent = {
  path: '/gymnastics-club-software',
  crumb: 'Gymnastics club software',
  title: 'Gymnastics Management Software, Made to Fit | Alex Grant',
  description: 'Gymnastics management software built around how your club runs: classes, camps, waitlists and payments, with no per-athlete fee. Book a 15 minute call.',
  h1: 'Gymnastics management software that fits how your club runs',
  lead: 'Classes by age and level, camps over the summer, a waitlist for every popular slot. The platform handles some of it and a spreadsheet does the rest. I build one system around how your club already runs, and it’s yours.',
  before: [
    {
      heading: 'Signs the club has outgrown it',
      bullets: [
        'The fee climbs each time you add gymnasts, coaches or a location.',
        'Levels, terms and camps don’t fit the registration form, so you work around them.',
        'The waitlist lives in a spreadsheet, and someone emails families when a spot opens.',
        'Each location keeps its own records, and nothing joins them up.',
        'Parents call the front desk to move a class, because they can’t do it themselves.',
      ],
    },
    {
      heading: 'What it takes off your hands',
      body: ['All of this runs today, at a group of children’s studios or a sewing school.'],
      bullets: [
        'Class and term registration, with a waitlist when a class fills.',
        'Camps, birthday parties, class packs and memberships in the same place.',
        'One schedule across every location, with coaches and class sizes.',
        'Online payments, including recurring memberships, deposits and payment plans.',
        'A confirmation email with a check-in code, and a text reminder the day before.',
      ],
    },
  ],
  proofHeading: 'Where it runs today',
  proofs: [PLAYDAY, TRNZK],
  after: [
    {
      heading: 'Gymnastics, martial arts and camps',
      body: [
        'I haven’t built for a gymnastics club yet. What I’ve built runs classes, camps, parties and memberships for a group of children’s art studios across several locations, and term bookings for a sewing school.',
        'A gymnastics club, a martial arts school and a summer camp do much of the same work. What’s particular to yours, like skill levels or belt testing, would be new. On the call I’ll tell you plainly what carries over.',
      ],
    },
    {
      heading: 'Cost, timing and the rest',
      faq: [
        ['What does custom gymnastics club software cost?', 'It depends on how much it has to do. The price moves most with what you run (classes, levels, camps, parties), how many locations you have, how families pay, and what has to come over from your current system. After the first call and a look at how you work, you get a fixed quote before anything is built.'],
        ['Is there a monthly fee?', 'There’s no fee per gymnast, class or location. Running it costs hosting, plus the card fees Square or Stripe charge on payments. You’ll see those running costs with the quote.'],
        ['Can it handle camp registration?', 'Yes. Camps sit beside your classes, and families book them from the same account they use for everything else. That’s how it works for a group of children’s studios today.'],
        ['Does it work across more than one location?', 'Yes. One schedule and one admin cover every location, and a manager can be set to see only their own. Playday runs all of its studios this way.'],
        ['Can I bring my families and classes over?', 'If your current system can export them, yes. You move over in stages, one part of the club at a time, so you keep taking bookings the whole way through.'],
        ['How long does it take?', 'You don’t wait for the whole thing. One part goes live, then the next, and the quote comes with a timeline for each.'],
      ],
    },
    {
      heading: 'How it works',
      steps: [
        ['A 15 minute call.', 'You tell me where it hurts. If a ready-made tool would do the job, I’ll say so.'],
        ['I look at how you work now.', 'The forms, the spreadsheets, the emails, and who does what.'],
        ['I build it and you move over in stages.', 'One part of the club first, then the rest once it’s working. I stay on to change it as you change.'],
      ],
    },
  ],
  related: [
    { href: '/dance-studio-software', label: 'Software for dance studios' },
    { href: '/custom-booking-software-for-studios', label: 'Booking software for art and class studios' },
    { href: '/wix-booking-alternative', label: 'Outgrown Wix Bookings?' },
  ],
}

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
