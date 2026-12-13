'use client'
import { useEffect } from 'react'
import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { GoogleAnalytics } from '@next/third-parties/google'
import { analyticsAllowed, analyticsAllowedAt } from '@/lib/analytics-paths'

const ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID
const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID

let historyWatched = false

/**
 * GA4 records a page view on every browser history change, so once the tag has loaded on an
 * allowed page, a client side navigation into an excluded path would still send that path and
 * its title. Google's own opt out flag, window['ga-disable-<id>'], is set from the new URL
 * before the address changes: this wrapper sits under Next's and GA's history patches (it is
 * installed first), so it runs before GA sees the change, and its popstate listener runs first.
 *
 * Clarity records the page itself, so it is stopped outright on the way into an excluded path.
 * It stays stopped until the next full page load.
 */
function watchHistory(ids: string[]) {
  if (historyWatched) return
  historyWatched = true
  const flags = window as unknown as Record<string, boolean>
  const apply = (url?: string | URL | null) => {
    const off = !analyticsAllowedAt(url, window.location.href)
    for (const id of ids) flags[`ga-disable-${id}`] = off
    if (off) (window as unknown as { clarity?: (method: string) => void }).clarity?.('stop')
  }
  apply()
  const { pushState, replaceState } = window.history
  window.history.pushState = function (this: History, data: unknown, unused: string, url?: string | URL | null) {
    apply(url)
    return pushState.call(this, data, unused, url)
  }
  window.history.replaceState = function (this: History, data: unknown, unused: string, url?: string | URL | null) {
    apply(url)
    return replaceState.call(this, data, unused, url)
  }
  window.addEventListener('popstate', () => apply())
}

// Token pages and the members area load no Google tag and no Clarity, and send nothing on client side navigation. The list is in analyticsAllowed.
export function Analytics({ gaId }: { gaId: string }) {
  const pathname = usePathname()
  useEffect(() => watchHistory(ADS_ID ? [gaId, ADS_ID] : [gaId]), [gaId])
  if (!analyticsAllowed(pathname)) return null
  return (
    <>
      <GoogleAnalytics gaId={gaId} />
      {/* The Ads tag has to be configured on the landing page, where the ad click id arrives, for the booked call conversion to be credited. */}
      {ADS_ID && (
        <Script id="google-ads-config" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('config',${JSON.stringify(ADS_ID)});`}
        </Script>
      )}
      {CLARITY_ID && (
        // Not id="clarity": an element with that id becomes window.clarity and the tag then fails to start.
        <Script id="clarity-tag" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${JSON.stringify(CLARITY_ID)});`}
        </Script>
      )}
    </>
  )
}
