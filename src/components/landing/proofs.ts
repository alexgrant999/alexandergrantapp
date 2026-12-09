import type { Proof } from './LandingPage'

// The same clients, signs and words the homepage shows. Change them in both places.
export const PLAYDAY: Proof = {
  name: 'Playday',
  link: { url: 'https://www.playday.com', site: 'playday.com' },
  shot: { image: '/videos/playday.jpg', alt: 'The Playday booking site' },
  sign: ['Full', 'The new Tribeca studio, on its first weekend'],
  summary: 'Six children’s art studios, six Wix sites and a pile of spreadsheets became one place. Families book and pay online, and the reminders send themselves.',
  quote: ['Thanks so much for the incredible work you are putting into this.', 'Megan Smith, Director of Family Relations'],
}

export const TRNZK: Proof = {
  name: 'TRNZK Sewing Classes',
  link: { url: 'https://trnzk.org', site: 'trnzk.org' },
  shot: { image: '/videos/sewing-class.jpg', alt: 'The TRNZK sewing class booking site' },
  sign: ['3', 'Terms booked through it'],
  summary: 'Term bookings, deposits and payment plans for a sewing school in Lennox Head. The owner now changes the dates each term and little else.',
}

export const ADVENTURELINE: Proof = {
  name: 'Adventureline',
  link: { url: 'https://adventureline.com.au', site: 'adventureline.com.au' },
  shot: { image: '/videos/adventureline.jpg', alt: 'The Adventureline online store' },
  sign: ['+69%', 'July sales, year on year'],
  summary: 'They were paying for ads every month and couldn’t tell what came back. I took over the ads, search and email. June was the biggest month the brand has had.',
  quote: ['Numbers are moving in the right direction which is great. Thanks again for steering us in the right direction!', 'Matt Browne, Owner'],
}

export const BALI_SPIRIT: Proof = {
  name: 'Bali Spirit Festival',
  link: { url: 'https://schedule.balispiritfestival.com', site: 'balispiritfestival.com' },
  shot: { image: '/videos/balispirit.jpg', alt: 'The Bali Spirit Festival schedule app' },
  sign: ['Offline', 'It keeps working out on the field, with no signal'],
  summary: 'A festival schedule people carry in their pocket all week. It took the place of scheduling software the festival was paying for every year.',
}

// Alex's own back office behind /dashboard and /portal. It holds client data, so no screenshot and no link.
export const BACK_OFFICE: Proof = {
  name: 'My own back office',
  sign: ['Portal', 'A private page for each of my clients'],
  summary: 'I built the system I run my consulting business on. Clients, projects, invoices, subscriptions, time and expenses sit in one place, and leads from this site land there too. Each client sees their projects and pays their invoices from their own page.',
}

export const TEDDY: Proof = {
  name: 'Teddy',
  link: { url: 'https://www.teddycalls.com', site: 'teddycalls.com' },
  shot: { image: '/videos/teddy.jpg', alt: 'The Teddy check-in call service' },
  sign: ['Calls', 'Made by an AI, between coaching sessions'],
  summary: 'A service I built for coaches. An AI rings each client to check in between sessions, and sends a text of the day’s routine if nobody picks up.',
}
