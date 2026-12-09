import { LandingPage, landingMetadata, landingViewport, type LandingContent } from '@/components/landing/LandingPage'
import { PLAYDAY } from '@/components/landing/proofs'

const content: LandingContent = {
  path: '/wix-booking-alternative',
  crumb: 'Wix booking alternative',
  title: 'Outgrown Wix Bookings? A Custom Booking Site | Alex Grant',
  description: 'When Wix or Squarespace can no longer handle your bookings, I build a system around how you already work. Built for Playday, 8 studios live. Book a 15 minute call.',
  h1: 'When your Wix site can no longer run your bookings',
  lead: 'It was fine when you started. Now it’s the Wix site, a spreadsheet, and someone copying between the two. I replace it with one booking system that fits how you already run your classes.',
  before: [
    {
      heading: 'Signs you’ve outgrown it',
      bullets: [
        'Bookings are in one place and payments in another, and someone matches them by hand.',
        'Staff type the same details into a spreadsheet, an invoice and an email.',
        'Parents email or call to change a date, because they can’t do it themselves.',
        'The booking form doesn’t fit how you really run a term, so you work around it.',
      ],
    },
    {
      heading: 'What I replace it with',
      body: [
        'One system, built from the way you already work: bookings, payments, invoicing and follow-up in the same place.',
        'Nobody has to relearn their job. The copying between tabs just stops.',
      ],
    },
  ],
  proofHeading: 'A Wix site that became a booking platform',
  proofs: [PLAYDAY],
  after: [
    {
      heading: 'What about my Google rankings?',
      body: [
        'It’s a fair worry. A site move loses rankings when old page addresses stop working. Before launch I point every old page at its new one, so the links and search results you’ve earned keep leading somewhere.',
      ],
      more: { href: '/articles/move-off-wix-without-losing-google-rankings', label: 'How I moved Playday’s studios off Wix and kept their Google rankings' },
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
    { href: '/custom-booking-software-for-studios', label: 'Booking software for art and class studios' },
    { href: '/custom-software-for-small-business', label: 'Custom software for small business' },
  ],
}

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
