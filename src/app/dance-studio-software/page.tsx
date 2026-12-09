import { LandingPage, landingMetadata, landingViewport, type LandingContent } from '@/components/landing/LandingPage'
import { PLAYDAY, TRNZK } from '@/components/landing/proofs'

const content: LandingContent = {
  path: '/dance-studio-software',
  crumb: 'Dance studio software',
  title: 'Dance Studio Software, Made to Fit Your Studio | Alex Grant',
  description: 'Dance studio and dance class software built around how your studio runs: scheduling, registration and payments, with no per-student fee. Book a 15 minute call.',
  h1: 'Dance studio software for when your platform stops fitting',
  lead: 'It was fine when the studio was small. Now the bill grows with every student, and whatever it can’t do lives in a spreadsheet and your inbox. I build one system around how your studio already runs, and it’s yours.',
  before: [
    {
      heading: 'Signs the studio has outgrown it',
      bullets: [
        'The monthly fee goes up every time you add students, staff or a location.',
        'Recital fees, costume orders or payment plans don’t fit the forms, so you work around them.',
        'Spreadsheets and a second app hold the season together.',
        'Parents email you to swap a class, because they can’t do it themselves.',
      ],
    },
    {
      heading: 'What it takes off your hands',
      body: ['This is the work dance studio management software should do for you. All of it runs today for a client, at a group of children’s art studios or a sewing school.'],
      bullets: [
        'Class registration and term bookings, with a waitlist when a class fills.',
        'Class scheduling on one calendar, across every teacher and location.',
        'Deposits, payment plans, class packs and memberships, paid online.',
        'Parents add their own children and change their own bookings.',
        'Confirmations and reminders that send themselves.',
      ],
    },
  ],
  proofHeading: 'Running today at two class businesses',
  proofs: [PLAYDAY, TRNZK],
  after: [
    {
      heading: 'What carries over to a dance studio',
      body: [
        'I haven’t built for a dance studio yet. What I’ve built runs classes, camps, parties and memberships for a group of children’s art studios, and term bookings with payment plans for a sewing school.',
        'Most of a dance studio’s week is the same work: classes by term, families with more than one child, payments in parts, a waitlist for the popular slots. What’s particular to dance, like recitals and costume orders, would be new. On the call I’ll tell you plainly which is which.',
      ],
    },
    {
      heading: 'Cost, timing and the rest',
      faq: [
        ['What does custom dance studio software cost?', 'It depends on how much it has to do. The price moves most with the kinds of booking you take (classes, terms, private lessons, camps), how families pay, how many locations you run, and what has to come over from your current system. After the first call and a look at how you work, you get a fixed quote before anything is built.'],
        ['Is there a monthly fee?', 'There’s no fee per student, class or location. Running it costs hosting, plus the card fees Square or Stripe charge on payments. You’ll see those running costs with the quote.'],
        ['Does it do class scheduling and registration?', 'Yes. Every dance class sits on one schedule with its teacher and class size. Parents register and pay online, and a full class starts a waitlist.'],
        ['Can I bring my families and classes over?', 'If your current system can export them, yes. You move over in stages, one part of the studio at a time, so you keep taking bookings the whole way through.'],
        ['How long does it take?', 'You don’t wait for the whole thing. One part goes live, then the next, and the quote comes with a timeline for each.'],
        ['Should I just pick a ready-made app?', 'If one fits your studio, yes. It costs less to start and you can be live this week. I’ll tell you on the call if that’s you.'],
      ],
    },
    {
      heading: 'How it works',
      steps: [
        ['A 15 minute call.', 'You tell me where it hurts. If a ready-made tool would do the job, I’ll say so.'],
        ['I look at how you work now.', 'The forms, the spreadsheets, the emails, and who does what.'],
        ['I build it and you move over in stages.', 'One part of the studio first, then the rest once it’s working. I stay on to change it as you change.'],
      ],
    },
  ],
  related: [
    { href: '/gymnastics-club-software', label: 'Software for gymnastics clubs and kids programs' },
    { href: '/custom-booking-software-for-studios', label: 'Booking software for art and class studios' },
    { href: '/wix-booking-alternative', label: 'Outgrown Wix Bookings?' },
  ],
}

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
