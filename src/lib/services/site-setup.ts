import type { SetupHelp, SiteSetup } from '@/lib/validators/site-report'

/**
 * What a page is running, read from its HTML: ad and analytics tags, the platform it is built
 * on, and booking and email tools. Then where Alex could help, chosen from fixed sentences.
 * Nothing here comes from the model or from the page's own words, so it is safe to link.
 *
 * A tag loaded by Google Tag Manager or by a later script does not show in the HTML, so "not
 * found" never means "not there".
 */

const TAGS: [name: string, pattern: RegExp][] = [
  ['Google Analytics', /googletagmanager\.com\/gtag\/js\?id=G-|['"]G-[A-Z0-9]{6,12}['"]|google-analytics\.com\/(analytics|ga)\.js/],
  ['Google Ads tag', /['"=]AW-\d{6,}|googleadservices\.com|googleads\.g\.doubleclick\.net/],
  ['Meta pixel (Facebook and Instagram ads)', /connect\.facebook\.net\/[^"'\s]*fbevents\.js|fbq\(\s*['"]init['"]/],
  ['Google Search Console tag', /<meta[^>]+name=["']?google-site-verification/i],
]
const TAG_MANAGER = /googletagmanager\.com\/(gtm\.js|ns\.html)|['"]GTM-[A-Z0-9]{4,9}['"]/

const PLATFORMS: [name: string, pattern: RegExp][] = [
  ['Shopify', /cdn\.shopify\.com|\.myshopify\.com|Shopify\.theme/],
  ['Wix', /static\.wixstatic\.com|static\.parastorage\.com|content=["']Wix\.com/],
  ['Squarespace', /static1\.squarespace\.com|squarespace-cdn\.com|<!-- This is Squarespace/],
  ['WooCommerce', /wp-content\/plugins\/woocommerce/],
  ['WordPress', /\/wp-content\/|\/wp-includes\//],
  ['Webflow', /assets\.website-files\.com|cdn\.prod\.website-files\.com|data-wf-site=/],
]

const BOOKING_TOOLS: [name: string, pattern: RegExp][] = [
  ['Mindbody', /mindbodyonline\.com|healcode\.com/],
  ['Momence', /momence\.com/],
  ['Calendly', /calendly\.com/],
  ['Acuity Scheduling', /acuityscheduling\.com/],
  ['Square Appointments', /squareup\.com\/appointments|app\.squareup\.com\/appointments|book\.squareup\.com/],
  ['Fresha', /fresha\.com/],
  ['Bookwhen', /bookwhen\.com/],
  ['Vagaro', /vagaro\.com/],
  ['Glofox', /glofox\.com/],
  ['Jane', /\.janeapp\.com/],
]

const EMAIL_TOOLS: [name: string, pattern: RegExp][] = [
  ['Klaviyo', /static\.klaviyo\.com|klaviyo\.com\/onsite/],
  ['Mailchimp', /chimpstatic\.com|list-manage\.com/],
]

const SOLO_TOOLS = ['Calendly', 'Acuity Scheduling', 'Jane']
const MAX_HELP = 3

function namesIn(html: string, list: [string, RegExp][]): string[] {
  return list.filter(([, pattern]) => pattern.test(html)).map(([name]) => name)
}

export function detectSetup(html: string): SiteSetup {
  const checks = TAGS.map(([name, pattern]) => ({ name, found: pattern.test(html) }))
  const has = (name: string) => checks.some(c => c.name === name && c.found)
  const viaTagManager = TAG_MANAGER.test(html)
  const platforms = namesIn(html, PLATFORMS).filter((name, _, all) => !(name === 'WordPress' && all.includes('WooCommerce')))
  const booking = namesIn(html, BOOKING_TOOLS)
  const email = namesIn(html, EMAIL_TOOLS)

  const help: SetupHelp[] = []
  if (platforms.includes('Shopify')) {
    help.push({
      title: 'Search, ads and email for your Shopify store',
      detail: 'Your store runs on Shopify. I run search, Google and Meta ads and email for independent Shopify stores, and send a one-page report each month on what was spent and what it brought in.',
      href: '/shopify-marketing-for-independent-stores',
    })
  }
  // A one-person diary tool is not a sign that someone needs a booking system built.
  const studioTool = booking.find(name => !SOLO_TOOLS.includes(name))
  if (studioTool) {
    help.push({
      title: `Booking that fits how you work, beyond ${studioTool}`,
      detail: `Your page sends people to ${studioTool} to book. If it does not fit how you run classes, parties or memberships, I build booking systems around the way a studio already works, with payments and one calendar for staff.`,
      href: '/custom-booking-software-for-studios',
    })
  } else if (platforms.includes('Wix')) {
    help.push({
      title: 'Bookings that have outgrown Wix',
      detail: 'Your site is built on Wix. If you take bookings through it and it is holding you back, I move studios onto one booking system built for them, where families book and pay online and staff run everything from one place.',
      href: '/wix-booking-alternative',
    })
  }

  const adTags = ['Google Ads tag', 'Meta pixel (Facebook and Instagram ads)'].filter(has)
  if (adTags.length > 0) {
    help.push({
      title: 'Ads you can tie to bookings or sales',
      detail: `This page carries a ${adTags.join(' and a ')}, so ads are running or have been. I cannot see the accounts from outside. On a call I can look at whether the spend is being measured against real bookings or sales, which is where most wasted budget hides.`,
      href: '/book?source=site-report',
    })
  } else if (!viaTagManager) {
    help.push({
      title: 'No ad tags found on this page',
      detail: 'I found no Google Ads or Meta tag here. If you do run ads, they may not be recording what they bring in. If you do not, I can tell you on a call whether ads would suit what you sell, before you spend anything.',
      href: '/book?source=site-report',
    })
  }

  if (!has('Google Analytics') && !viaTagManager) {
    help.push({
      title: 'Seeing where your visitors come from',
      detail: 'I found no Google Analytics on this page, so there may be no record of how people find you or what they do next. I set up Analytics and Search Console so each decision rests on numbers.',
      href: '/book?source=site-report',
    })
  }

  if (help.length === 0) {
    help.push({
      title: 'A second pair of eyes on the numbers',
      detail: 'Your tracking looks to be in place. What I cannot see from outside is what it says. On a call I can look at your search and ad figures with you and say what I would change first.',
      href: '/book?source=site-report',
    })
  }

  return { checks, viaTagManager, also: [...platforms, ...booking, ...email], help: help.slice(0, MAX_HELP) }
}
