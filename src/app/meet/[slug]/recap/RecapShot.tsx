/**
 * A demo's screenshot, served by the image route after its own access check.
 *
 * A plain img on purpose, never next/image's default loader: the optimizer fetches the file itself
 * without the visitor's cookies, so every members only image would fail its check, and it caches by
 * URL rather than by viewer. With the cookie on the request, the route can decide per person.
 *
 * With stored dimensions the box is held at the right shape before the file arrives, and a portrait
 * crop gets the narrow column. Without them the page cannot know the shape, so the image shows at its
 * own size once loaded, capped to the column and to 40rem tall, and is never stretched.
 */
export function RecapShot({
  slug,
  itemId,
  alt,
  caption,
  width,
  height,
}: {
  slug: string
  itemId: string
  alt: string
  caption: string | null
  width?: number | null
  height?: number | null
}) {
  const sized = !!width && !!height
  const tall = sized && height! > width!
  return (
    <figure className={`mr-shot${sized ? ' is-sized' : ''}${tall ? ' is-tall' : ''}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/meet/${encodeURIComponent(slug)}/recap/image/${encodeURIComponent(itemId)}`}
        alt={alt}
        width={width ?? 1600}
        height={height ?? 1000}
        loading="lazy"
        decoding="async"
      />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}
