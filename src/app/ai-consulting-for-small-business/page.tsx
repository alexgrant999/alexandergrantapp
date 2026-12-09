import type { Metadata } from 'next'
import { LandingPage, landingMetadata, landingViewport } from '@/components/landing/LandingPage'
import { AI_CONSULTING_FOR_SMALL_BUSINESS as code } from '@/components/landing/content/ai-consulting-for-small-business'
import { getLiveContent } from '@/lib/services/page-content'

export const viewport = landingViewport

export async function generateMetadata(): Promise<Metadata> {
  return landingMetadata(await getLiveContent(code))
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LandingPage content={await getLiveContent(code)} searchParams={searchParams} />
}
