import { LandingPage, landingMetadata, landingViewport, type LandingContent } from '@/components/landing/LandingPage'
import { PLAYDAY, BACK_OFFICE } from '@/components/landing/proofs'

const content: LandingContent = {
  path: '/custom-crm-for-small-business',
  crumb: 'Custom CRM for small business',
  title: 'Custom CRM for Small Business, Built to Fit | Alex Grant',
  description: 'A custom CRM and client portal built around how you look after customers. What it costs, and when custom beats off the shelf. Book a 15 minute call.',
  h1: 'A custom CRM built around how you look after customers',
  lead: 'Your customers live in an inbox, a spreadsheet and your head. The CRMs you’ve tried wanted you to work their way. I build one around yours, and give your clients a page of their own if they need one.',
  before: [
    {
      heading: 'Where customers slip through',
      bullets: [
        'Customer details sit in an inbox, a spreadsheet and the invoicing app, and they don’t agree.',
        'The CRM you pay for is full of screens you don’t use, and still missing the one you need.',
        'Follow-ups happen when someone remembers.',
        'Clients email to ask what they owe, or for a copy of last month’s invoice.',
        'Only you know where everything is.',
      ],
    },
    {
      heading: 'What a custom CRM can hold',
      body: ['What goes in it depends on your business. Between my own back office and the booking platform I built for Playday, all of this is running today:'],
      bullets: [
        'Customers with their projects or bookings, in one place.',
        'Invoices, subscriptions and card payments.',
        'Time and expenses logged against each client.',
        'Reminders and follow-up emails that send themselves.',
        'A private portal where each client sees their work and pays what they owe.',
      ],
    },
  ],
  proofHeading: 'Two running today',
  proofs: [PLAYDAY, BACK_OFFICE],
  after: [
    {
      heading: 'Custom or off the shelf?',
      body: [
        'If an off-the-shelf CRM fits, use it. It costs less to start and you can be working in it this week. I’ll tell you on the call if that’s you.',
        'Custom is worth it when you’re bending the business to fit the tool, paying for seats and add-ons you barely use, or copying between three apps by hand every day.',
      ],
    },
    {
      heading: 'Cost, timing and the rest',
      faq: [
        ['How much does a custom CRM cost?', 'It depends on what it has to hold and do. The price moves most with how many kinds of record you keep (customers, projects, bookings), whether clients get their own portal, what it connects to, like payments and email, and how much comes over from the tools you use now. After the first call and a look at how you work, you get a fixed quote before anything is built.'],
        ['Can you build a custom client portal?', 'Yes. Each of my own clients has a private page where they see their projects and pay their invoices. I can build the same for your customers, showing whatever they need to see.'],
        ['What does it cost to run?', 'Hosting, plus card fees if you take payments through it. There’s no fee per user or per seat. You’ll see the running costs with the quote.'],
        ['Can my data come over from what I use now?', 'If your current tools can export it, yes. Spreadsheets, an old CRM, your invoicing app. The records come across and you switch over in stages, so nothing stops while you move.'],
        ['How long does custom CRM development take?', 'You don’t wait for the whole thing. One part goes live, then the next, and the quote comes with a timeline for each.'],
      ],
    },
    {
      heading: 'How it works',
      steps: [
        ['A 15 minute call.', 'You tell me where it hurts. If a ready-made tool would do the job, I’ll say so.'],
        ['I look at how you work now.', 'Who your customers are, what you keep about them, and what happens between the first enquiry and the last invoice.'],
        ['I build it and you move over in stages.', 'One part of the business first, then the rest once it’s working. I stay on to change it as you change.'],
      ],
    },
  ],
  related: [
    { href: '/custom-software-for-small-business', label: 'Custom software for small business' },
    { href: '/ai-consulting-for-small-business', label: 'AI help for small business' },
    { href: '/site-report', label: 'Free report on your website' },
  ],
}

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
