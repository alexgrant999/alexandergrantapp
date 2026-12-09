import { LandingPage, landingMetadata, landingViewport } from '@/components/landing/LandingPage'
import { WIX_BOOKING_ALTERNATIVE as content } from '@/components/landing/content/wix-booking-alternative'

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
