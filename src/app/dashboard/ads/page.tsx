export const dynamic = 'force-dynamic'
import { OverviewView } from '@/components/ads/OverviewView'
import { readRange } from '@/components/ads/params'
import { getAdsOverview } from '@/lib/services/ads-report'

export const metadata = { title: 'Ads' }

// No loading.tsx and no Suspense around the figures, on purpose. With either one, Next 16.2 answers a
// Server Action that revalidates with the shell first and the figures after, and when Google takes
// longer than that first answer the page stays stale and the Refresh button stays pending for good.
export default async function AdsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const range = readRange((await searchParams).range)
  return <OverviewView range={range} result={await getAdsOverview(range)} />
}
