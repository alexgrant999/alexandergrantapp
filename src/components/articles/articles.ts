export type Article = {
  slug: string
  /** The H1 and the name in the index. */
  title: string
  /** The title tag. */
  metaTitle: string
  description: string
  /** One or two sentences under the H1, also shown in the index. */
  lead: string
  /** ISO dates. Change `modified` when the text changes. */
  published: string
  modified: string
  image: string
}

export const SITE_URL = 'https://alexandergrant.app'

// Newest first. The index page and the sitemap both read this list.
export const ARTICLES: Article[] = [
  {
    slug: 'move-off-wix-without-losing-google-rankings',
    title: 'Moving off Wix without losing your Google rankings',
    metaTitle: 'Moving Off Wix Without Losing Your Google Rankings | Alex Grant',
    description: 'How I moved Playday’s studios off Wix onto their own booking platform: the redirect map, the order of work, what broke on day one and how to check it worked.',
    lead: 'Playday’s studios each had a Wix site on its own domain. I moved them onto one booking platform, a studio at a time. This is what I did to keep Google sending families to the right page, and what I’d do earlier next time.',
    published: '2026-12-05',
    modified: '2026-12-05',
    image: '/videos/playday.jpg',
  },
  {
    slug: 'birthday-party-booking-system-for-studios',
    title: 'Birthday party bookings for a studio: dates, deposits and follow-up',
    metaTitle: 'Birthday Party Booking System for Studios | Alex Grant',
    description: 'A party is not a class booking. How a studio can take party enquiries, hold dates, collect deposits and final payments, and what to ask of any party booking software.',
    lead: 'A class is booked in a minute. A party takes a few weeks, a deposit, a contract and several conversations. Here is how the party side works on the platform I built for Playday, and what to look for in any party booking system.',
    published: '2026-12-05',
    modified: '2026-12-05',
    image: '/videos/playday.jpg',
  },
]

export function getArticle(slug: string): Article {
  const article = ARTICLES.find(a => a.slug === slug)
  if (!article) throw new Error(`Unknown article: ${slug}`)
  return article
}

export const articleUrl = (article: Article) => `${SITE_URL}/articles/${article.slug}`

const DATE = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' })
export const formatArticleDate = (iso: string) => DATE.format(new Date(`${iso}T00:00:00Z`))
