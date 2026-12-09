'use client'

import { cloneElement, isValidElement, type DragEvent, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import type { FieldPath, LandingRenderers, Shot } from '@/components/landing/types'
import { EditableField } from './EditableField'
import { describePath } from './labels'
import { blockKey, splitItemPath } from './ops'
import { setActiveShot, useEditor } from './store'
import { setUi, useUi } from './ui'
import { pictureFrom, uploadInto } from './upload'

/*
 * The editor's renderers for LandingView. Blocks and rows get data attributes on their own element
 * (cloned, never wrapped), so the page's sibling selectors and layout stay exactly as visitors see them.
 * Everything the editor draws on top lives in the overlay, outside the page's markup.
 */

function mark(children: ReactNode, attributes: Record<string, string>): ReactNode {
  if (isValidElement(children) && typeof children.type === 'string') {
    return cloneElement(children as ReactElement<Record<string, unknown>>, attributes)
  }
  return (
    <div style={{ display: 'contents' }} {...attributes}>
      {children}
    </div>
  )
}

const SLOT_CLASS =
  'cursor-pointer outline-offset-0! hover:outline-2! hover:outline-dashed! hover:outline-(--pe-pencil)! focus:outline-2! focus:outline-solid! focus:outline-(--pe-pencil)! aria-invalid:outline-2! aria-invalid:outline-dashed! aria-invalid:outline-(--pe-warn)! data-[pe-dropping]:outline-4! data-[pe-dropping]:outline-solid! data-[pe-dropping]:outline-(--pe-pencil)!'

function ShotSlot({ path, shot, className, width, height }: { path: FieldPath; shot: Shot; className: string; width: number; height: number }) {
  const issue = useEditor(s => s.showIssues && s.issues.some(i => i.path.startsWith(`${path}.`)))
  const name = useEditor(s => describePath(s.doc, path))
  const dropping = useUi(s => s.dropShot === path)

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setActiveShot(path)
      setUi({ focusHandle: { kind: 'shot', key: path } })
    }
  }
  function onDragOver(event: DragEvent<HTMLElement>) {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setUi({ hoverShot: path, dropShot: path })
  }
  function onDragLeave() {
    setUi({ dropShot: null })
  }
  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setUi({ dropShot: null })
    const file = pictureFrom(event.dataTransfer)
    if (file) void uploadInto(path, file)
  }

  const shared = {
    'data-pe-shot': path,
    'data-pe-dropping': dropping ? '' : undefined,
    tabIndex: 0,
    role: 'button',
    'aria-label': shot.image ? `${name}: ${shot.alt || 'no description yet'}. Press Enter to change it.` : `${name}: empty. Press Enter to add a picture.`,
    'aria-invalid': issue || undefined,
    className: `${className} ${SLOT_CLASS}`,
    onFocus: () => setActiveShot(path),
    onClick: () => setActiveShot(path),
    onKeyDown,
    onDragOver,
    onDragLeave,
    onDrop,
  }
  if (shot.image) {
    return <img src={shot.image} width={width} height={height} alt={shot.alt} draggable={false} {...shared} />
  }
  return <div style={{ aspectRatio: `${width} / ${height}` }} {...shared} className={`${shared.className} outline-2! outline-dashed! outline-(--pe-edge)! outline-offset-0!`} />
}

function EditableLink({ path, link, className }: { path: FieldPath; link: { href: string; label: string }; className: string }) {
  const labelPath = /^proofs\.\d+\.link$/.test(path) ? `${path}.site` : `${path}.label`
  return (
    <a className={className} href={link.href || undefined} draggable={false} data-pe-link={path} onFocus={() => setUi({ linkBar: path })}>
      <EditableField path={labelPath} value={link.label} kind="plain" />
    </a>
  )
}

/** The booking section as a still: the same box as the live one, saying what visitors get there. */
function BookingStill({ callMinutes }: { callMinutes: number }) {
  return (
    <section className="lp-book" id="book">
      <div className="lp-wrap lp-book-in">
        <div className="lp-book-intro">
          <h2 className="lp-h2">Book a {callMinutes} minute call</h2>
          <p>The booking section is the same on every landing page and is not edited here.</p>
        </div>
        <div className="grid min-h-[520px] place-content-center gap-2 rounded-[3px] border border-dashed border-(--pe-edge) p-8 text-center font-(family-name:--pe-font) text-[16px] text-(--pe-text-2)">
          <p className="m-0 text-[18px] font-bold text-(--pe-text)">Booking calendar</p>
          <p className="m-0 max-w-[36ch]">Visitors pick a day and a time for a {callMinutes} minute call here, or write by WhatsApp or email.</p>
        </div>
      </div>
    </section>
  )
}

export function editorRenderers(callMinutes: number): LandingRenderers {
  return {
    field: (path, value, kind) => <EditableField path={path} value={value} kind={kind} />,
    shot: (path, shot, { className, width, height }) => (shot ? <ShotSlot path={path} shot={shot} className={className} width={width} height={height} /> : null),
    block: (ref, children) => mark(children, { 'data-pe-block': blockKey(ref) }),
    item: (ref, children) => mark(children, { 'data-pe-item': ref.path, 'data-pe-list': splitItemPath(ref.path)?.list ?? ref.path, 'data-pe-type': ref.type }),
    link: (path, link, { className }) => (link ? <EditableLink path={path} link={link} className={className} /> : null),
    booking: () => <BookingStill callMinutes={callMinutes} />,
  }
}

export { BookingStill }
