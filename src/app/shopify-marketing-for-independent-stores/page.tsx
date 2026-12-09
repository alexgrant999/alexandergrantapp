import { LandingPage, landingMetadata, landingViewport } from '@/components/landing/LandingPage'
import { SHOPIFY_MARKETING_FOR_INDEPENDENT_STORES as content } from '@/components/landing/content/shopify-marketing-for-independent-stores'

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
