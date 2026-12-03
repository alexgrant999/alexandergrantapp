import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { sessionPlan } from '@/lib/meetup-sessions'
import { getGroupForPoll } from '@/lib/services/meetup-hub'
import { publishedRecapHref } from '@/lib/services/meetup-recap'

const TAB = 'inline-flex min-h-11 items-center border-b-2 px-1 text-sm font-medium'
const OUT = 'inline-flex min-h-11 items-center gap-1.5 text-sm text-[#8b85ff] underline-offset-4 hover:underline'

/**
 * The same header on every dashboard page of one session: the way back to the list, the three
 * host pages as tabs, and what members see for this session, each in a new tab.
 */
export async function SessionNav({ poll, current }: { poll: { id: string; slug: string; title: string }; current: 'times' | 'run-sheet' | 'recap' }) {
  const base = `/dashboard/meetups/${poll.id}`
  const hasPlan = sessionPlan(poll.slug) !== null
  const [group, recapHref] = await Promise.all([getGroupForPoll(poll.slug), publishedRecapHref(poll.slug, { member: null, host: false })])

  const tabs = [
    { key: 'times', href: base, label: 'Times and answers' },
    ...(hasPlan ? [{ key: 'run-sheet', href: `${base}/run-sheet`, label: 'Running sheet' }] : []),
    { key: 'recap', href: `${base}/recap`, label: 'Recap' },
  ]
  const site = [
    { href: `/meet/${poll.slug}`, label: 'Poll page' },
    ...(hasPlan ? [{ href: `/meet/${poll.slug}/session`, label: 'Session page' }] : []),
    ...(recapHref ? [{ href: recapHref, label: 'Recap page' }] : []),
    ...(group ? [{ href: `/meet/hub/${group.slug}`, label: `${group.name} hub` }] : []),
  ]

  return (
    <div className="mb-6">
      <nav aria-label="Breadcrumb" className="text-sm text-[#c8c8d8]">
        <Link href="/dashboard/meetups" className="inline-flex min-h-11 items-center text-[#8b85ff] underline-offset-4 hover:underline">Meetups</Link>
        <span className="mx-2" aria-hidden="true">/</span>
        <span>{poll.title}</span>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-x-8 border-b border-[#1e1e2e]">
        <nav aria-label="This session">
          <ul className="flex flex-wrap gap-x-6">
            {tabs.map(t => (
              <li key={t.key}>
                <Link
                  href={t.href}
                  aria-current={t.key === current ? 'page' : undefined}
                  className={`${TAB} ${t.key === current ? 'border-[#8b85ff] text-[#e8e8f0]' : 'border-transparent text-[#c8c8d8] hover:text-[#e8e8f0]'}`}
                >
                  {t.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="What members see">
          <ul className="flex flex-wrap items-center gap-x-5">
            <li className="text-sm text-[#c8c8d8]">Members see:</li>
            {site.map(s => (
              <li key={s.href}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={OUT}>
                  {s.label} <ExternalLink size={13} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  )
}
