/**
 * Everything the Ask assistant may say about Alex and his work, as plain data. Copied from
 * what the homepage (src/app/page.tsx), src/components/landing/proofs.ts and the AI help page
 * (src/components/landing/content/ai-consulting-for-small-business.ts) already publish.
 * Client figures are client-approved: change one here only when it changes there.
 *
 * The `fits` lines are not facts to repeat. They tell the assistant which case to point a
 * visitor to.
 */

export type CaseFact = {
  name: string
  site: string
  kind: 'marketing' | 'software'
  what: string
  story: string[]
  figures: [label: string, value: string][]
  quote?: { text: string; by: string }
  fits: string
}

export const ABOUT = {
  name: 'Alex Grant (Alexander Grant)',
  base: 'New York, working internationally',
  lines: [
    'One person for the marketing and the software.',
    'Helps independent studios and shops sell more.',
    'Works with a small number of independent businesses at a time: shops, studios and services that are too big for off-the-shelf tools and too small for an agency.',
    'Runs the ads, search and email that bring customers in, and builds the booking, store and back-office software that keeps them.',
    'Every month the client gets one plain report that covers both, on what the work did to their sales.',
    'Everything he does for a client is measured in what shows up in the till. If a service does not move that number, he says so and they stop doing it.',
    'The software is made to measure. He starts from how the staff and customers already do things and builds to fit that, so nobody has to relearn their job.',
    'He tells people honestly whether he can help.',
  ],
}

export const SERVICES: { name: string; detail: string }[] = [
  {
    name: 'Ads and search',
    detail: 'Google and Meta ads, SEO and email. Judged by what shows up in sales each month, and the client gets the same report Alex reads.',
  },
  {
    name: 'Software made to measure',
    detail:
      'A business already has a way of working, often spread across a Wix or Squarespace site, Google Docs, Mailchimp and a few spreadsheets. Alex replaces them with one system built around it from the ground up: bookings, store, invoicing and customer portal. Staff keep working the way they do, without the copying between tabs.',
  },
  {
    name: 'Email and text follow-up',
    detail: 'Welcome emails, review requests, cart reminders and text messages that go out on their own, including after the business closes for the day.',
  },
  {
    name: 'AI set up and run for you',
    detail:
      'For owners who want AI to take routine work off them and do not have time to learn it. Alex sets it up around how the business already runs, runs it and fixes it. Jobs AI is doing for Alex or for a client today: answering enquiries, including after closing; chasing the follow-ups that slip when the owner is busy; watching the ad accounts and flagging what needs a person; writing the first draft of the monthly report; making a check-in call, and sending a text if nobody picks up. Anything that needs a person still goes to a person. He starts with one job, the one that costs the owner the most time, and once it is working moves to the next. If a ready-made tool would do the job, or AI will not help, he says so. He does not do strategy decks or staff training.',
  },
]

export const CASES: CaseFact[] = [
  {
    name: 'Adventureline',
    site: 'adventureline.com.au',
    kind: 'marketing',
    what: 'An outdoor apparel store on Shopify, in Australia.',
    story: [
      'Before: ads on Google and Meta every month with no clear line from the spend to the orders. The owners wanted to spend less and sell more, and to understand which was which.',
      'Alex took over the Google and Meta accounts, rebuilt the campaigns around the products that actually sell, rewrote 22 collections and 57 products for search, and fixed email automations that had been promising a discount code that did not exist.',
      'Once a month the owners get a one-page report in plain words: what was spent, what it brought in, what changes next.',
      'June set a record, the biggest month in the brand\'s history. When the owners asked to spend less, Alex cut Google ad spend by 29% from June to July and each dollar of ads brought in more sales than before. Organic search position roughly halved year on year.',
    ],
    figures: [
      ['July sales, year on year', '+69%'],
      ['July orders, year on year', '+84%'],
      ['Winter season sales', '+34%'],
      ['Search position, July, year on year', '31 to 17'],
    ],
    quote: { text: 'Numbers are moving in the right direction which is great. Thanks again for steering us in the right direction!', by: 'Matt Browne, Owner' },
    fits: 'Online stores, especially on Shopify. Ad spend that nobody can tie to sales, weak search traffic, email that is not doing its job.',
  },
  {
    name: 'Playday',
    site: 'playday.com',
    kind: 'software',
    what: 'A chain of children\'s art studios in New York and Hoboken.',
    story: [
      'Before: classes, camps and birthday parties across six studios, a Wix site for each, booked through forms and phone calls, paid in a mix of ways, and tracked by staff in spreadsheets.',
      'Alex replaced the Wix sites with one booking platform he built for them. Families book and pay online. Staff run every studio from one admin.',
      'It covers bookings (classes, camps, birthday parties, class packs and memberships, with waitlists), Square payments (gift cards, promo codes, sibling discounts, recurring membership billing), invoicing (party deposits and final invoices, partner invoices) and one calendar across every studio with teachers, capacity and check-in.',
      'Confirmation emails go out with a QR code for check-in, text reminders go the day before inside quiet hours, review requests follow a first visit, and staff get an alert when a party enquiry or a waitlist spot needs a human.',
      'Studios have moved onto it one by one since August. The new Tribeca studio opened on it and was full for its first weekend.',
    ],
    figures: [
      ['Studios live on it', '8'],
      ['People using it since the August launch', '30,844'],
      ['Children added by their families', '2,277'],
      ['Families booked, Tribeca opening weekend', '35'],
    ],
    quote: { text: 'Thanks so much for the incredible work you are putting into this.', by: 'Megan Smith, Director of Family Relations' },
    fits: 'Studios and class businesses, especially with more than one location. Bookings by forms, phone and spreadsheets, Wix or Squarespace booking that has run out of road, payments in a mix of ways.',
  },
  {
    name: 'Find Yoga',
    site: 'findyoga.com.au',
    kind: 'software',
    what: 'Australia\'s yoga studio and class directory.',
    story: ['Alex rebuilt it from a legacy site into a fast, searchable one, with every studio, class and event in one place.'],
    figures: [
      ['Listings', '6,478'],
      ['Events published', '15,727'],
      ['Google impressions, August to October', '400,000'],
    ],
    fits: 'Directories and listings sites, and any business stuck on an old site that is slow or hard to search.',
  },
  {
    name: 'Bali Spirit Festival',
    site: 'balispiritfestival.com',
    kind: 'software',
    what: 'A festival schedule app for the Bali Spirit Festival.',
    story: ['A festival schedule that works offline on the field, replacing scheduling software that cost the festival more than $7,000 a year.'],
    figures: [
      ['People using it during festival week', '4,941'],
      ['Sessions scheduled', '450+'],
      ['Average time in the app per visit', '8 min'],
    ],
    fits: 'Events, festivals and retreats. Schedules people need on their phone, and costly off-the-shelf event software.',
  },
  {
    name: 'TRNZK Sewing Classes',
    site: 'trnzk.org',
    kind: 'software',
    what: 'A sewing school in Lennox Head.',
    story: ['Term bookings with deposits, payment plans and class caps. The owner now changes dates each term and little else.'],
    figures: [
      ['Terms booked through it', '3'],
      ['Weekly class slots', '7'],
      ['Pay by', 'Deposit and balance'],
    ],
    fits: 'Small class and course businesses. Term bookings, deposits, payment plans and class caps done by hand.',
  },
]

export const OTHER_BUILDS: { name: string; what: string; site: string }[] = [
  { name: 'Teddy', what: 'Check-in calls between coaching sessions', site: 'teddycalls.com' },
  { name: 'AcuApp', what: 'Board exam prep for acupuncturists', site: 'acuapp.io' },
]

/** What Alex does first, in his own published words. The assistant picks the one that fits. */
export const FIRST_STEPS: { when: string; step: string }[] = [
  {
    when: 'Ads, search or email are not bringing in sales',
    step: 'Look at the ad accounts, search and email next to the actual sales, find which spend ties to orders, and rebuild around the products that actually sell.',
  },
  {
    when: 'Bookings, payments or admin are done by hand or spread across tools',
    step: 'Start from how the staff and customers already do things, then replace the scattered tools with one system built to fit that.',
  },
  {
    when: 'Customers are not coming back, or follow-up is done by hand',
    step: 'Set up the emails and texts that should go out on their own: confirmations, reminders, review requests and cart reminders.',
  },
  {
    when: 'It is not clear yet what is wrong',
    step: 'A free 15 minute call to hear what the business sells and what is not working, then an honest answer on whether Alex can help.',
  },
]

export const BOOKING = { path: '/book', minutes: 15, free: true }
export const SITE_REPORT_PATH = '/site-report'
export const CONTACT_EMAIL = 'alexandergrantapp@gmail.com'
