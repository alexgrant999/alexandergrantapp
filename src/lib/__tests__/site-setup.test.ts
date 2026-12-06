import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { detectSetup } from '@/lib/services/site-setup'
import { siteReportSchema } from '@/lib/validators/site-report'

const found = (html: string) => detectSetup(html).checks.filter(c => c.found).map(c => c.name)

describe('detectSetup', () => {
  it('finds analytics, ad and search console tags', () => {
    const html = `<meta name="google-site-verification" content="abc">
      <script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC123DEF4"></script>
      <script>gtag('config', 'AW-123456789'); fbq('init', '1234');</script>`
    assert.deepEqual(found(html), ['Google Analytics', 'Google Ads tag', 'Meta pixel (Facebook and Instagram ads)', 'Google Search Console tag'])
  })

  it('finds nothing on a bare page and offers analytics and ads help', () => {
    const setup = detectSetup('<html><body><h1>Hello</h1></body></html>')
    assert.deepEqual(found('<html></html>'), [])
    assert.equal(setup.viaTagManager, false)
    assert.deepEqual(setup.help.map(h => h.title), ['No ad tags found on this page', 'Seeing where your visitors come from'])
  })

  it('does not call tags missing when Tag Manager could be loading them', () => {
    const setup = detectSetup(`<script src="https://www.googletagmanager.com/gtm.js?id=GTM-ABCD12"></script>`)
    assert.equal(setup.viaTagManager, true)
    assert.deepEqual(setup.help.map(h => h.title), ['A second pair of eyes on the numbers'])
  })

  it('points a Shopify store at the Shopify page', () => {
    const setup = detectSetup(`<link href="https://cdn.shopify.com/s/files/1/theme.css"><script src="https://static.klaviyo.com/onsite/js/klaviyo.js"></script>`)
    assert.deepEqual(setup.also, ['Shopify', 'Klaviyo'])
    assert.equal(setup.help[0].href, '/shopify-marketing-for-independent-stores')
  })

  it('names the booking tool and prefers it over the Wix note', () => {
    const setup = detectSetup(`<img src="https://static.wixstatic.com/a.png"><a href="https://clients.mindbodyonline.com/x">Book</a>`)
    assert.deepEqual(setup.also, ['Wix', 'Mindbody'])
    assert.equal(setup.help[0].href, '/custom-booking-software-for-studios')
    assert.ok(!setup.help.some(h => h.href === '/wix-booking-alternative'))
  })

  it('does not offer a booking system to someone using a one-person diary tool', () => {
    const setup = detectSetup(`<a href="https://calendly.com/x">Book</a>`)
    assert.deepEqual(setup.also, ['Calendly'])
    assert.ok(!setup.help.some(h => h.href === '/custom-booking-software-for-studios'))
  })

  it('never offers more than three things, has no dashes, and fits the report schema', () => {
    const setup = detectSetup(`<link href="https://cdn.shopify.com/x.css"><a href="https://momence.com/x">Book</a>`)
    assert.equal(setup.help.length, 3)
    assert.ok(!/[–—]/.test(JSON.stringify(setup)))
    assert.ok(siteReportSchema.shape.setup.safeParse(setup).success)
  })
})
