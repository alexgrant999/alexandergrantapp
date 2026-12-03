/**
 * Above the H1 on pages one level down. The last item is the current page.
 * Plain anchors, not Link: a soft navigation from a tagged page into /meet/hub would let the
 * Google tag already running there record the hub's address.
 */
export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav className="mh-crumbs" aria-label="Breadcrumb">
      <ol>
        {items.map((item, i) => (
          <li key={`${item.label}-${i}`}>
            {i === items.length - 1 || !item.href
              ? <span aria-current={i === items.length - 1 ? 'page' : undefined}>{item.label}</span>
              : <a href={item.href}>{item.label}</a>}
          </li>
        ))}
      </ol>
    </nav>
  )
}
