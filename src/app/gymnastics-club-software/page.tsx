import { LandingPage, landingMetadata, landingViewport } from '@/components/landing/LandingPage'
import { GYMNASTICS_CLUB_SOFTWARE as content } from '@/components/landing/content/gymnastics-club-software'

export const metadata = landingMetadata(content)
export const viewport = landingViewport

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={content} searchParams={searchParams} />
}
