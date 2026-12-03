import type { RecapItemView } from '@/lib/services/meetup-recap'
import { RecapShot } from './RecapShot'

export function isWebLink(url: string): boolean {
  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

/** "playday.com" from "https://www.playday.com/locations". */
export function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, '')
}

/** A YouTube link on a demo is its recording, shown as "Watch the demo" ahead of the other links. */
export function isVideoLink(url: string): boolean {
  if (!isWebLink(url)) return false
  const host = hostOf(url)
  return host === 'youtu.be' || host === 'youtube.com' || host === 'm.youtube.com'
}

/** A link to this demo's own recording route, which plays on the page instead of showing as a link. */
function isOwnRecording(url: string, path: string): boolean {
  try {
    return new URL(url).pathname === path
  } catch {
    return false
  }
}

/** Member supplied links: only http and https, opened in a new tab, never followed by search engines. */
export function RecapLinks({ links }: { links: { label: string; url: string }[] }) {
  const safe = links.filter(l => isWebLink(l.url))
  if (safe.length === 0) return null
  return (
    <div className="mr-links">
      {safe.map((l, i) => (
        <a key={`${l.url}-${i}`} className="bk-textlink" href={l.url} target="_blank" rel="noopener noreferrer nofollow">
          {l.label}<span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
    </div>
  )
}

/** One demo: who and how long, what it was, its screenshot and its links. Names are plain text in phase one. */
export function RecapDemo({ slug, item }: { slug: string; item: RecapItemView }) {
  const video = item.links.find(l => isVideoLink(l.url))
  const recordingPath = `/meet/${encodeURIComponent(slug)}/recap/video/${encodeURIComponent(item.id)}`
  const recording = item.links.find(l => isOwnRecording(l.url, recordingPath))
  const links = item.links.filter(l => l !== video && l !== recording)
  return (
    <li className="mr-demo" id={`demo-${item.id}`}>
      {(item.member || item.minutes) && (
        <p className="mr-demo-by">
          {item.member ? <b>{item.member.name}</b> : <span />}
          {item.minutes ? <span>{item.minutes} {item.minutes === 1 ? 'minute' : 'minutes'}</span> : null}
        </p>
      )}
      <h3 className="mr-h3">{item.title}</h3>
      {item.body && <p>{item.body}</p>}
      {item.hasImage && (
        <RecapShot
          slug={slug}
          itemId={item.id}
          alt={`Screenshot from ${item.member ? `${item.member.name}’s` : 'the'} demo of ${item.title}`}
          caption={item.caption}
          width={item.imageWidth}
          height={item.imageHeight}
        />
      )}
      {recording && (
        <figure className="mr-video">
          <video controls preload="metadata" playsInline src={recordingPath} aria-label={`Recording of ${item.member ? `${item.member.name}’s` : 'the'} demo of ${item.title}`} />
          <figcaption>The recording of this demo{item.minutes ? `, ${item.minutes} minutes` : ''}. Members only.</figcaption>
        </figure>
      )}
      {video && (
        <p className="mr-watch">
          <a className="bk-textlink" href={video.url} target="_blank" rel="noopener noreferrer nofollow">
            Watch the demo{item.minutes ? `, ${item.minutes} minutes` : ''}<span className="sr-only"> of {item.title} (opens in a new tab)</span>
          </a>
        </p>
      )}
      <RecapLinks links={links} />
    </li>
  )
}
