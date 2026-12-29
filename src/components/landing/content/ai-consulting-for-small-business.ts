import type { LandingContent } from '../types'
import { ADVENTURELINE, PLAYDAY, TEDDY } from '../proofs'

export const AI_CONSULTING_FOR_SMALL_BUSINESS: LandingContent = {
  path: '/ai-consulting-for-small-business',
  crumb: 'AI consultant',
  title: 'AI Consulting for Small Business, Done for You | Alex Grant',
  description: 'I’m Alex Grant, an AI consultant in New York. Pick one job that eats your week. I set up the AI agent or automation to do it, run it and fix it. Book a free 15 minute call.',
  h1: 'AI consulting for small business, done for you',
  lead: 'I’m Alex Grant, an AI consultant in New York. Pick one job that eats your week, like answering the customer who writes at 11pm. I set AI up to do it, run it and fix it.',
  before: [
    {
      heading: 'What it can take off your plate',
      body: ['Each of these is a job AI is doing for me or for a client today. Pick one and get a short plan for it.'],
      bullets: [
        'Answer inquiries, including after you close.',
        'Chase the follow-ups that slip when you’re busy.',
        'Watch the ad accounts and flag what needs a person.',
        'Write the first draft of the monthly report.',
        'Make a check-in call, and send a text if nobody picks up.',
      ],
    },
    {
      heading: 'Who you’d be working with',
      body: [
        'I’m Alex Grant, based in New York. I work with a few independent businesses at a time, so you always get me.',
        'I built Teddy, an AI service that rings coaches’ clients between sessions. I also built the booking software for six children’s art studios, and took over the ads, search and email for an outdoor clothing store.',
      ],
      image: { image: '/images/home/alex.jpg', alt: 'Alex Grant, smiling, in a blue shirt against a grey studio wall.' },
    },
  ],
  proofHeading: 'My own AI service, then booking software and ads for two clients',
  proofs: [TEDDY, PLAYDAY, ADVENTURELINE],
  after: [
    {
      heading: 'How it works',
      steps: [
        ['A free 15 minute call.', 'You tell me where the day goes.'],
        ['I pick one job to hand over first.', 'The one that costs you the most time, set up around how you already work. A small one starts at $500.'],
        ['I run it, then widen it.', 'Once the first automation is working, the next one. I stay on to watch it and fix it.'],
      ],
    },
    {
      heading: 'Why not just buy a tool?',
      body: [
        'If a ready-made AI tool does the job, buy it. I’ll tell you that on the call.',
        'Most owners don’t need another login. They need someone to work out which jobs are worth handing over, set it up around how the business already runs, and keep an eye on it. Anything that needs a person still goes to a person.',
      ],
    },
    {
      heading: 'Is it a fit?',
      body: [
        'I work with small businesses, studios and services, usually with the owner. If you want a strategy deck or staff training, I’m not that.',
        'It suits a business where routine work eats the day: inquiries, bookings, follow-up, reports. If I don’t think AI will help, I’ll say so on the call.',
      ],
      more: { href: '/site-report', label: 'Not ready to talk? Get a free report on your website' },
    },
    {
      heading: 'Before you book',
      faq: [
        ['What does AI consulting cost?', 'From $500 to set up one small job. The price moves most with how much the AI has to do and what it has to connect to. The first call is free, and you’ll know the full price, including what it costs to keep it running, before anything starts.'],
        ['Do I have to learn a new tool?', 'No. I set it up around how you already work, then I run it and fix it.'],
        ['What happens when the AI agent can’t answer?', 'A person gets it. The agent does the routine part, and anything that needs a person still goes to one. I keep an eye on it, and I fix it when it breaks.'],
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
