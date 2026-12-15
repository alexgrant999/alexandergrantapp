export const dynamic = 'force-dynamic'
import { notFound } from 'next/navigation'
import { AccountView } from '@/components/ads/AccountView'
import { readRange, readScope, readTab } from '@/components/ads/params'
import { getAdsSeries } from '@/lib/services/ads-board'
import { findAdsAccount, getAdsAccountReport, getAdsChanges, listAdsAccounts } from '@/lib/services/ads-report'
import { getAdsVisitors } from '@/lib/services/ads-visitors'
import { adsAccountKeySchema } from '@/lib/validators/ads'

export const metadata = { title: 'Ads' }

// No loading.tsx and no Suspense around the figures, on purpose: see the note in ../page.tsx.
export default async function AdsAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ account: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const key = adsAccountKeySchema.safeParse((await params).account)
  const account = key.success ? listAdsAccounts().find(ref => ref.key === key.data) : undefined
  if (!account) notFound()

  // The same test getAdsVisitors makes before it reads anything.
  const full = findAdsAccount(account.key)
  const visitorsConnected = Boolean(full?.ga4PropertyId && full.appHost)

  const query = await searchParams
  const range = readRange(query.range)
  const tab = readTab(query.tab)
  const scope = readScope(query)
  const [result, visitors, changes, series] = await Promise.all([
    getAdsAccountReport(account.key, range, scope),
    tab === 'visitors' ? getAdsVisitors(account.key, range, scope) : undefined,
    tab === 'changes' ? getAdsChanges(account.key, scope) : undefined,
    tab === 'summary' ? getAdsSeries(account.key, range, scope) : undefined,
  ])

  return <AccountView account={account} range={range} tab={tab} requested={scope} mistyped={query.campaign !== undefined || query.group !== undefined} result={result} visitors={visitors} changes={changes} series={series} visitorsConnected={visitorsConnected} />
}
