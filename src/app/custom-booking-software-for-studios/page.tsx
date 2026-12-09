import { LandingPage, landingMetadata, landingViewport } from '@/components/landing/LandingPage'
import { CUSTOM_BOOKING_SOFTWARE_FOR_STUDIOS as content } from '@/components/landing/content/custom-booking-software-for-studios'

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
