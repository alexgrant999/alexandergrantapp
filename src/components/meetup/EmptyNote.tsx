/** A ruled block with one bold line and a sentence: nothing here yet, or not up yet. */
export function EmptyNote({ title, body, link }: { title: string; body: string; link?: { href: string; label: string } }) {
  return (
    <div className="mh-empty">
      <b>{title}</b>
      <p>{body}</p>
      {link && <p><a className="bk-textlink" href={link.href}>{link.label}</a></p>}
    </div>
  )
}
