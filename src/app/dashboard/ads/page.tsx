export const dynamic = 'force-dynamic'
import { BoardView } from '@/components/ads/BoardView'
import { readRange } from '@/components/ads/params'
import { getAdsBoard } from '@/lib/services/ads-board'
import { getAdsSeriesAction } from './actions'

export const metadata = { title: 'Ads' }

// No loading.tsx and no Suspense around the figures, on purpose. With either one, Next 16.2 answers a
// Server Action that revalidates with the shell first and the figures after, and when Google takes
// longer than that first answer the page stays stale and the Refresh button stays pending for good.
export default async function AdsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams
  const range = readRange(query.range)
  // Matched against the accounts the board returns, so anything else in the address shows every account.
  const accountKey = typeof query.account === 'string' ? query.account : null
  return <BoardView range={range} accountKey={accountKey} result={await getAdsBoard(range)} loadSeries={getAdsSeriesAction} />
}
