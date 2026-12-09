import type { MetadataRoute } from 'next'
import { ARTICLES } from '@/components/articles/articles'

const SITE_URL = 'https://alexandergrant.app'

// Public pages only. /portal holds tokenised client links and must never be listed.
const PUBLIC_PATHS = ['/', '/wix-booking-alternative', '/custom-booking-software-for-studios', '/shopify-marketing-for-independent-stores', '/custom-software-for-small-business', '/ai-consulting-for-small-business', '/dance-studio-software', '/gymnastics-club-software', '/custom-crm-for-small-business', '/site-report', '/resources', '/sms', '/privacy', '/terms']

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...PUBLIC_PATHS.map(path => ({ url: `${SITE_URL}${path}` })),
    { url: `${SITE_URL}/articles` },
    ...ARTICLES.map(a => ({ url: `${SITE_URL}/articles/${a.slug}`, lastModified: a.modified })),
  ]
}
