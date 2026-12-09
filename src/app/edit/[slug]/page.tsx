import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { findLandingPageBySlug, LANDING_PAGES } from '@/components/landing/registry'
import { PageEditor } from '@/components/page-editor/PageEditor'
import { hasSession } from '@/lib/auth/session'
import { CALL_MINUTES } from '@/lib/services/booking'
import { getPageEditorState } from '@/lib/services/page-content'

type Props = { params: Promise<{ slug: string }> }

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const page = findLandingPageBySlug(slug)
  return { title: page ? `Editing ${page.crumb}` : 'Page editor' }
}

export default async function EditPage({ params }: Props) {
  if (!(await hasSession())) redirect('/auth/login')
  const { slug } = await params
  const page = findLandingPageBySlug(slug)
  if (!page) notFound()
  const state = await getPageEditorState(page.path)
  if (!state) notFound()
  const pages = LANDING_PAGES.map(p => ({ path: p.path, crumb: p.crumb }))
  return <PageEditor key={state.path} initial={state} pages={pages} callMinutes={CALL_MINUTES} />
}
