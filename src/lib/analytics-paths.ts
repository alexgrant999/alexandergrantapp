/**
 * Pages whose URL carries a token, or that belong to the members area, load no Google tag,
 * so the URL is never sent to Google as the page location. Pure, and tested path by path
 * in src/lib/__tests__/analytics-paths.test.ts. A new token route must be added here.
 *
 * - /book/manage/[token]: can cancel or move a call.
 * - /meet/hub and below: the members area, including /meet/hub/[group]/sign-in/[token].
 * - /meet/[slug]/follow-up/[token]: the one week follow-up link.
 */
export function analyticsAllowed(pathname: string): boolean {
  let path: string
  try {
    path = decodeURIComponent(pathname)
  } catch {
    return false
  }
  path = path.toLowerCase().replace(/\/{2,}/g, '/')
  if (!path.startsWith('/')) path = `/${path}`

  const under = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`)
  if (path.startsWith('/book/manage')) return false
  if (under('/meet/hub')) return false
  if (/^\/meet\/[^/]+\/follow-up(\/|$)/.test(path)) return false
  return true
}

/**
 * The same rule for a URL handed to history.pushState or replaceState, which may be absolute,
 * relative or missing (missing keeps the current address). Used to switch the Google tags off
 * before a client side navigation lands on an excluded path. Fails closed on a URL it cannot read.
 */
export function analyticsAllowedAt(url: string | URL | null | undefined, current: string): boolean {
  try {
    return analyticsAllowed(new URL(url ?? current, current).pathname)
  } catch {
    return false
  }
}
