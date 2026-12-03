import type { Metadata } from 'next'
import type { ReactNode } from 'react'

/**
 * Every page in the members area sends no referrer, so following a link from the hub, its sign in
 * pages or a sign in link never passes a hub address on to the next page, its Google tags or another
 * site. Pages inherit this field because metadata merges shallowly and none of them set referrer.
 */
export const metadata: Metadata = { referrer: 'no-referrer' }

export default function HubLayout({ children }: { children: ReactNode }) {
  return children
}
