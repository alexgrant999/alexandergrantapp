import type { Metadata } from 'next'
import { ArticleIndex, articleViewport } from '@/components/articles/ArticleShell'
import { SITE_URL } from '@/components/articles/articles'

const TITLE = 'Articles on Booking Systems and Moving Off Wix | Alex Grant'
const DESCRIPTION = 'Write-ups from client work for studio and shop owners: moving a business off Wix, taking party bookings and deposits, and what I’d do again.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/articles` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/articles`, type: 'website' },
}

export const viewport = articleViewport

export default function ArticlesPage() {
  return <ArticleIndex />
}
