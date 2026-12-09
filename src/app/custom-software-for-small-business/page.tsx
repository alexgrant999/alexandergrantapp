import { LandingPage, landingMetadata, landingViewport } from '@/components/landing/LandingPage'
import { CUSTOM_SOFTWARE_FOR_SMALL_BUSINESS as content } from '@/components/landing/content/custom-software-for-small-business'

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
