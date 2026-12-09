import type { LandingContent } from './types'
import { AI_CONSULTING_FOR_SMALL_BUSINESS } from './content/ai-consulting-for-small-business'
import { CUSTOM_BOOKING_SOFTWARE_FOR_STUDIOS } from './content/custom-booking-software-for-studios'
import { CUSTOM_CRM_FOR_SMALL_BUSINESS } from './content/custom-crm-for-small-business'
import { CUSTOM_SOFTWARE_FOR_SMALL_BUSINESS } from './content/custom-software-for-small-business'
import { DANCE_STUDIO_SOFTWARE } from './content/dance-studio-software'
import { GYMNASTICS_CLUB_SOFTWARE } from './content/gymnastics-club-software'
import { SHOPIFY_MARKETING_FOR_INDEPENDENT_STORES } from './content/shopify-marketing-for-independent-stores'
import { WIX_BOOKING_ALTERNATIVE } from './content/wix-booking-alternative'

/** Every page the editor can open. The content here is the version in code, which a page shows until an edited version is published. */
export const LANDING_PAGES: readonly LandingContent[] = [AI_CONSULTING_FOR_SMALL_BUSINESS, CUSTOM_BOOKING_SOFTWARE_FOR_STUDIOS, CUSTOM_CRM_FOR_SMALL_BUSINESS, CUSTOM_SOFTWARE_FOR_SMALL_BUSINESS, DANCE_STUDIO_SOFTWARE, GYMNASTICS_CLUB_SOFTWARE, SHOPIFY_MARKETING_FOR_INDEPENDENT_STORES, WIX_BOOKING_ALTERNATIVE]

export function findLandingPage(path: string): LandingContent | undefined {
  return LANDING_PAGES.find(p => p.path === path)
}

/** '/dance-studio-software' and 'dance-studio-software' both find the page. */
export function findLandingPageBySlug(slug: string): LandingContent | undefined {
  return findLandingPage(`/${slug.replace(/^\/+/, '')}`)
}
