import { LandingPage, landingMetadata, landingViewport, type LandingContent } from '@/components/landing/LandingPage'
import { TEDDY } from '@/components/landing/proofs'

const content: LandingContent = {
  path: '/ai-consulting-for-small-business',
  crumb: 'AI help for small business',
  title: 'AI Consultant for Small Business, Done for You | Alex Grant',
  description: 'I set up and run AI agents that answer enquiries, follow up leads and draft the reports for independent shops, studios and services. Done for you. Book a 15 minute call.',
  h1: 'AI put to work in your small business, done for you',
  lead: 'You keep hearing AI could take the routine work off you, and you don’t have time to learn it. I set it up, run it and fix it, so the enquiry at 11pm gets an answer and nothing sits waiting for you.',
  before: [
    {
      heading: 'What it can take off your plate',
      body: ['Each of these is a job AI is doing for me or for a client today.'],
      bullets: [
        'Answer enquiries, including after you close.',
        'Chase the follow-ups that slip when you’re busy.',
        'Watch the ad accounts and flag what needs a person.',
        'Write the first draft of the monthly report.',
        'Make a check-in call, and send a text if nobody picks up.',
      ],
    },
    {
      heading: 'Why not just buy a tool?',
      body: [
        'If a ready-made AI tool does the job, buy it. I’ll tell you that on the call.',
        'Most owners don’t need another login. They need someone to work out which jobs are worth handing over, set it up around how the business already runs, and keep an eye on it. Anything that needs a person still goes to a person.',
      ],
    },
  ],
  proofHeading: 'AI I built that is working today',
  proofs: [TEDDY],
  after: [
    {
      heading: 'Try it before you call',
      body: [
        'The box at the top of my homepage is an AI I set up. Tell it what you sell and what isn’t working, and it writes back from what I’ve built and run for clients.',
        'The free site report is another. Type in your address and it reads your site and writes a short, honest report in about half a minute.',
      ],
    },
    {
      heading: 'Is it a fit?',
      body: [
        'I work with independent shops, studios and services, usually with the owner. If you want a strategy deck or staff training, I’m not that.',
        'It suits a business where routine work eats the day: enquiries, bookings, follow-up, reports. If I don’t think AI will help, I’ll say so on the call.',
      ],
    },
    {
      heading: 'How it works',
      steps: [
        ['A 15 minute call.', 'You tell me where the day goes. If a ready-made tool would do the job, I’ll say so.'],
        ['I pick one job to hand over first.', 'The one that costs you the most time, set up around how you already work.'],
        ['I run it, then widen it.', 'Once the first job is working, the next one. I stay on to watch it and fix it.'],
      ],
    },
  ],
  related: [
    { href: '/site-report', label: 'Free report on your website' },
    { href: '/custom-software-for-small-business', label: 'Custom software for small business' },
    { href: '/shopify-marketing-for-independent-stores', label: 'Shopify SEO, ads and email' },
    { href: '/custom-booking-software-for-studios', label: 'Booking software for art and class studios' },
  ],
}

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
