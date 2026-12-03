import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Breadcrumbs } from '@/components/meetup/Breadcrumbs'
import { EmptyNote } from '@/components/meetup/EmptyNote'
import { HubShell } from '@/components/meetup/HubShell'
import { NextSession, nextSessionHref } from '@/components/meetup/NextSession'
import { ResourceForm } from '@/components/meetup/ResourceForm'
import { SignInForm } from '@/components/meetup/SignInForm'
import { currentMember, currentViewer } from '@/lib/services/meetup-auth'
import { getGroup, nextGroupSession } from '@/lib/services/meetup-hub'
import { listResources, RESOURCE_LAYER_LABELS } from '@/lib/services/meetup-resources'
import { MEETUP_RESOURCE_LAYERS } from '@/lib/validators/meetup-hub'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ group: string }> }

export const metadata: Metadata = { title: 'Resources', robots: { index: false, follow: false } }

const CSS = `
  .mx-layer + .mx-layer { margin-top:clamp(36px,4vw,56px); }
  .mx-list { list-style:none; margin:14px 0 0; padding:0; border-top:1px solid var(--ink); }
  .mx-list > li { padding:16px 0 18px; border-bottom:1px solid var(--line); }
  .mx-name { margin:0; font:600 1.25rem/1.25 'Besley',serif; letter-spacing:-.01em; }
  .mx-name a { color:var(--green); text-decoration:underline; text-underline-offset:5px; text-decoration-thickness:1px; }
  .mx-name a:hover { text-decoration-thickness:2px; }
  .mx-host { font-family:inherit; font-size:1rem; font-weight:400; color:var(--muted); letter-spacing:0; margin-left:8px; }
  .mx-list p { margin:6px 0 0; max-width:62ch; }
  .mx-fits b { font-weight:600; }
  .mx-by { color:var(--muted); }
  .mx-list details { margin-top:8px; }
  .mx-list summary { display:inline-flex; align-items:center; min-height:44px; cursor:pointer; color:var(--green); font-weight:600; text-decoration:underline; text-underline-offset:5px; }
  textarea.mx-stack { min-height:96px; }
`

/** Where a link really goes, shown beside the name the member typed. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const LAYERS = MEETUP_RESOURCE_LAYERS.map(value => ({ value, label: RESOURCE_LAYER_LABELS[value] }))

/** The tools the group uses, by where they sit in a stack. Members and the host read it, and add to it. */
export default async function ResourcesPage({ params }: Props) {
  const group = await getGroup((await params).group)
  if (!group) notFound()
  const [member, viewer, next] = await Promise.all([currentMember(group.id), currentViewer(group.id), nextGroupSession(group.id)])
  const layers = await listResources(group.id, viewer)
  const hubHref = `/meet/hub/${group.slug}`
  const nav = { nextSessionHref: next ? nextSessionHref(next) : null, hostLink: viewer.host ? { href: '/dashboard/meetups', label: 'Host dashboard' } : null }

  if (!layers) {
    return (
      <HubShell group={group} member={null} current="resources" {...nav}>
        <div className="bk-grid">
          <div className="bk-intro">
            <h1 className="bk-h1 bk-h1-quiet">Resources are for members</h1>
            <p className="bk-lead">The tools people here use, and how they fit together. Sign in with the email you used to save your seat.</p>
          </div>
          <div className="bk-step">
            <SignInForm group={group.slug} groupName={group.name} idPrefix="x" hint="The one you used to save your seat." />
          </div>
        </div>
      </HubShell>
    )
  }

  const count = layers.reduce((n, l) => n + l.items.length, 0)

  return (
    <HubShell group={group} member={member} current="resources" fact="Members only" {...nav}>
      <style>{CSS}</style>
      <div className="bk-grid">
        <div className="bk-intro">
          <Breadcrumbs items={[{ label: group.name, href: hubHref }, { label: 'Resources' }]} />
          <h1 className="bk-h1 bk-h1-quiet">Resources</h1>
          <p className="bk-lead">The tools people here use, grouped by where they sit in a stack, with what each one connects to.</p>
          {layers.length > 1 && (
            <ul className="mh-list">
              {layers.map(l => <li key={l.layer}><a className="bk-textlink" href={`#${l.layer}`}>{l.label}</a><span>{l.items.length}</span></li>)}
            </ul>
          )}
        </div>
        <div className="bk-step">
          {count === 0 && <EmptyNote title="Nothing listed yet" body="Add the first one below: a tool you use, a link to it, and how it fits with the rest of what you run." />}
          {layers.map(l => (
            <section key={l.layer} id={l.layer} className="mx-layer" aria-labelledby={`h-${l.layer}`}>
              <h2 id={`h-${l.layer}`} className="bk-h2">{l.label}</h2>
              <ul className="mx-list">
                {l.items.map(r => (
                  <li key={r.id}>
                    <h3 className="mx-name">
                      {r.url
                        ? <a href={r.url} target="_blank" rel="noopener noreferrer nofollow">{r.name}<span className="sr-only"> (opens in a new tab)</span></a>
                        : r.name}
                      {r.url && <span className="mx-host"> {hostOf(r.url)}</span>}
                    </h3>
                    <p>{r.summary}</p>
                    {r.stack && <p className="mx-fits"><b>How it fits: </b>{r.stack}</p>}
                    <p className="mx-by">{r.addedBy ? `Added by ${r.addedBy}` : 'From a session recap'}</p>
                    {r.canEdit && (
                      <details>
                        <summary>Change {r.name}</summary>
                        <ResourceForm group={group.slug} layers={LAYERS} resource={r} />
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="bk-aside">
          <section className="mh-aside-block" aria-labelledby="h-add">
            <h2 id="h-add" className="bk-h3">Add one</h2>
            <p className="bk-copy">Something you use that others here might want. It goes on the list straight away, with your name on it.</p>
            <ResourceForm group={group.slug} layers={LAYERS} />
          </section>
          {next && <NextSession next={next} id="h-next" />}
        </div>
      </div>
    </HubShell>
  )
}
