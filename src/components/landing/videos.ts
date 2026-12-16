/** One presenter video: /presenter/<slug>.mp4, .jpg and .vtt. `terms` matches the ad keyword (utm_term) it was written for. */
type PageVideo = { slug: string; terms?: RegExp }

// The first video for a page is the one everybody else sees, so it carries no `terms`.
const PAGE_VIDEOS: Record<string, PageVideo[]> = {
  '/ai-consulting-for-small-business': [
    { slug: 'ai-consultant' },
    { slug: 'ai-automation', terms: /automat/i },
    { slug: 'ai-agents', terms: /\bagents?\b|assistant|chatbot|receptionist/i },
  ],
  '/custom-booking-software-for-studios': [{ slug: 'studio-booking' }],
  '/wix-booking-alternative': [{ slug: 'wix-booking' }],
  '/dance-studio-software': [{ slug: 'dance-studio' }],
  '/gymnastics-club-software': [{ slug: 'gymnastics-club' }],
  '/custom-crm-for-small-business': [{ slug: 'custom-crm' }],
  '/custom-software-for-small-business': [{ slug: 'custom-software' }],
  '/shopify-marketing-for-independent-stores': [{ slug: 'shopify-marketing' }],
}

/** The video for a page, chosen by what the visitor searched for. Undefined when the page has none. */
export function landingVideoSlug(path: string, searched = ''): string | undefined {
  const videos = PAGE_VIDEOS[path]
  return (videos?.find(v => v.terms?.test(searched)) ?? videos?.[0])?.slug
}
