'use client'

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ChevronDown, GripVertical, ImagePlus, Images, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react'
import { isSafeHref } from '@/components/landing/inline'
import type { FieldPath, Shot } from '@/components/landing/types'
import { cn } from '@/lib/utils'
import { addRow, blockLabel, moveBlockTo, moveRowTo, rowName } from './commands'
import { ui } from './chrome'
import { describePath } from './labels'
import { getAt, parseBlockKey, removeItem, removePart, runIndexOf, sectionAt, sectionKind, SECTION_KINDS, setField, splitItemPath } from './ops'
import { AddMenu, BlockMenu, ItemMenu } from './Menus'
import { RichToolbar } from './RichToolbar'
import { startDrag } from './drag'
import { commit, setActiveShot, setUpload, useEditor } from './store'
import { setUi, useUi } from './ui'
import { retryUpload, uploadInto } from './upload'

export const CanvasContext = createContext<RefObject<HTMLDivElement | null> | null>(null)

type Box = { top: number; left: number; width: number; height: number }

function sameBox(a: Box | null, b: Box | null) {
  return a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)
}

function attr(name: string, value: string) {
  return `[${name}="${CSS.escape(value)}"]`
}

/** Where an element sits inside the canvas, measured after every render so the tools follow the page as it changes. */
function useBox(selector: string | null): Box | null {
  const canvas = useContext(CanvasContext)
  const [box, setBox] = useState<Box | null>(null)
  useLayoutEffect(() => {
    const root = canvas?.current
    const el = root && selector ? root.querySelector<HTMLElement>(selector) : null
    let next: Box | null = null
    if (root && el) {
      const outer = root.getBoundingClientRect()
      const inner = el.getBoundingClientRect()
      next = { top: inner.top - outer.top, left: inner.left - outer.left, width: inner.width, height: inner.height }
    }
    setBox(prev => (sameBox(prev, next) ? prev : next))
  })
  return box
}

function useFocusHandle(kind: 'block' | 'item' | 'shot', key: string, ref: RefObject<HTMLElement | null>) {
  const wanted = useUi(s => s.focusHandle?.kind === kind && s.focusHandle.key === key)
  useEffect(() => {
    if (!wanted || !ref.current) return
    ref.current.focus({ preventScroll: false })
    setUi({ focusHandle: null })
  })
}

const HANDLE =
  'pointer-events-auto relative inline-flex min-h-11 touch-none select-none items-center gap-1.5 rounded-[3px] border border-(--pe-edge) bg-(--pe-bar) px-2.5 text-[15px] font-bold text-(--pe-text) shadow-[0_8px_20px_-10px_oklch(8%_.012_270/.9)] cursor-grab hover:border-(--pe-pencil) hover:bg-(--pe-raise) aria-expanded:border-(--pe-pencil) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--pe-pencil)'

function BlockTools({ blockKey, strong }: { blockKey: string; strong: boolean }) {
  const canvas = useContext(CanvasContext)
  const box = useBox(attr('data-pe-block', blockKey))
  const doc = useEditor(s => s.doc)
  const open = useUi(s => s.menu?.kind === 'block' && s.menu.key === blockKey)
  const adding = useUi(s => s.menu?.kind === 'add' && s.menu.anchor === blockKey)
  // While a field in this block is being typed in, the handle keeps to its own place on the block's
  // top edge instead of riding down under the top bar, where a phone keyboard pushes the field.
  const typingInside = useUi(s => s.focusBlock === blockKey && s.focusField !== null)
  const handle = useRef<HTMLButtonElement>(null)
  const dragged = useRef(false)
  useFocusHandle('block', blockKey, handle)
  const ref = parseBlockKey(blockKey)
  if (!box || !ref) return null
  const section = sectionAt(doc, ref)
  const kindLabel = ref.kind === 'proofs' ? 'Client stories' : SECTION_KINDS.find(k => k.kind === (section ? sectionKind(section) : 'text'))?.label
  const name = blockLabel(doc, ref)
  const at = runIndexOf(doc, ref)
  const triggerId = `pe-block-${blockKey}`
  const addId = `pe-add-${blockKey}`

  // The handle sits on the block's top edge, in the padding between sections so it never covers
  // words, and rides down a sticky strip so it stays in view under the top bar while the block is
  // on screen, except while Alex is typing in the block.
  return (
    <>
      <div aria-hidden className={`pointer-events-none absolute border ${strong || open ? 'border-solid border-(--pe-pencil)' : 'border-dashed border-(--pe-edge)'}`} style={box} />
      <div className={`pointer-events-none absolute ${open ? 'z-30' : 'z-10'}`} style={{ top: box.top - 22, left: Math.max(4, box.left + 8), width: 1, height: Math.max(box.height - 40, 44) }}>
        <div className={typingInside ? 'w-max' : 'sticky top-16 w-max'}>
          <button
            ref={handle}
            id={triggerId}
            type="button"
            data-pe-chrome
            data-pe-handle-block={blockKey}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`${name}, ${kindLabel}. Drag to move, Alt and an arrow key to move, Enter for options.`}
            className={HANDLE}
            onFocus={() => setUi({ focusBlock: blockKey, focusField: null })}
            onPointerDown={event => {
              const root = canvas?.current
              const source = root?.querySelector<HTMLElement>(attr('data-pe-block', blockKey))
              if (!root || !source) return
              startDrag(event, {
                source,
                container: root,
                from: at,
                label: name,
                targets: () => Array.from(root.querySelectorAll<HTMLElement>('[data-pe-block]')),
                onDrop: (from, to) => moveBlockTo(from, to, 'drag'),
                onEnd: moved => {
                  dragged.current = moved
                },
              })
            }}
            onClick={() => {
              if (dragged.current) {
                dragged.current = false
                return
              }
              setUi({ menu: open ? null : { kind: 'block', key: blockKey } })
            }}
          >
            <GripVertical size={18} aria-hidden />
            <span>{kindLabel}</span>
            <ChevronDown size={16} aria-hidden />
          </button>
          {open ? <BlockMenu blockKey={blockKey} triggerId={triggerId} style={{ top: 52, left: 0 }} /> : null}
        </div>
      </div>
      <button
        id={addId}
        type="button"
        data-pe-chrome
        aria-haspopup="menu"
        aria-expanded={adding}
        className={cn(HANDLE, 'absolute z-10 cursor-pointer -translate-x-1/2')}
        style={{ top: box.top + box.height - 22, left: box.left + box.width / 2 }}
        onClick={() => setUi({ menu: adding ? null : { kind: 'add', gap: at + 1, anchor: blockKey } })}
      >
        <Plus size={18} aria-hidden />
        Add a section
      </button>
      {adding ? <AddMenu gap={at + 1} triggerId={addId} style={{ top: box.top + box.height + 30, left: Math.max(4, box.left + box.width / 2 - 128), zIndex: 30 }} /> : null}
    </>
  )
}

function ItemTools({ path, strong }: { path: FieldPath; strong: boolean }) {
  const canvas = useContext(CanvasContext)
  const box = useBox(attr('data-pe-item', path))
  const name = useEditor(s => describePath(s.doc, path))
  const open = useUi(s => s.menu?.kind === 'item' && s.menu.path === path)
  const typingInside = useUi(s => s.focusItem === path && s.focusField !== null)
  const handle = useRef<HTMLButtonElement>(null)
  const dragged = useRef(false)
  useFocusHandle('item', path, handle)
  const item = splitItemPath(path)
  if (!box || !item) return null
  const triggerId = `pe-item-${path}`
  // Beside the row when the gutter has room. On narrow screens, just above the row at its right end,
  // so it never covers the words being edited.
  const roomy = box.left - 52 >= 4
  const top = roomy ? box.top + Math.min(0, (box.height - 44) / 2) : box.top - 48
  const left = roomy ? box.left - 52 : Math.max(4, box.left + box.width - 44)

  return (
    <>
      <div aria-hidden className={`pointer-events-none absolute border ${strong || open ? 'border-solid border-(--pe-edge)' : 'border-dashed border-(--pe-edge)'}`} style={{ top: box.top - 4, left: box.left - 6, width: box.width + 12, height: box.height + 8 }} />
      <div className={`pointer-events-none absolute ${open ? 'z-30' : 'z-10'}`} style={{ top, left, width: 44, height: Math.max(box.height - (top - box.top), 44) }}>
        {/* Sticks lower than a block handle, so the two never sit on top of each other, and not at all while its row is being typed in. */}
        <div className={typingInside ? undefined : 'sticky top-[116px]'}>
          <button
            ref={handle}
            id={triggerId}
            type="button"
            data-pe-chrome
            data-pe-handle-item={path}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`${name}. Drag to move, Alt and an arrow key to move, Enter for options.`}
            className={cn(HANDLE, 'size-11 justify-center px-0')}
            onFocus={() => setUi({ focusItem: path, focusField: null })}
            onPointerDown={event => {
              const root = canvas?.current
              const source = root?.querySelector<HTMLElement>(attr('data-pe-item', path))
              if (!root || !source) return
              startDrag(event, {
                source,
                container: root,
                from: item.index,
                label: `${rowName(path).toLowerCase()} ${item.index + 1}`,
                targets: () => Array.from(root.querySelectorAll<HTMLElement>(attr('data-pe-list', item.list))),
                onDrop: (from, to) => moveRowTo(item.list, from, to, 'drag'),
                onEnd: moved => {
                  dragged.current = moved
                },
              })
            }}
            onClick={() => {
              if (dragged.current) {
                dragged.current = false
                return
              }
              setUi({ menu: open ? null : { kind: 'item', path } })
            }}
          >
            <GripVertical size={20} aria-hidden />
          </button>
          {open ? <ItemMenu path={path} triggerId={triggerId} style={roomy ? { top: 50, left: 0 } : { top: 50, right: 0 }} /> : null}
        </div>
      </div>
    </>
  )
}

function ShotTools({ path }: { path: FieldPath }) {
  const box = useBox(attr('data-pe-shot', path))
  const shot = useEditor(s => getAt(s.doc, path) as Shot | undefined)
  const upload = useEditor(s => s.uploads[path])
  const altIssue = useEditor(s => (s.showIssues ? s.issues.find(i => i.path === `${path}.alt`)?.message : undefined))
  const name = useEditor(s => describePath(s.doc, path))
  const file = useRef<HTMLInputElement>(null)
  const first = useRef<HTMLButtonElement>(null)
  useFocusHandle('shot', path, first)
  if (!box || !shot) return null
  const empty = !shot.image
  const altId = `pe-alt-${path}`

  return (
    <div data-pe-chrome className="pointer-events-none absolute" style={box}>
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={event => {
          const picked = event.target.files?.[0]
          event.target.value = ''
          if (picked) void uploadInto(path, picked)
        }}
      />
      <div role="group" aria-label={`${name} tools`} className="pointer-events-auto absolute top-3 right-3 flex flex-wrap justify-end gap-1.5">
        <button ref={first} type="button" className={`${ui.btn} border border-(--pe-edge) bg-(--pe-bar)`} onClick={() => file.current?.click()}>
          <Upload size={18} aria-hidden />
          {empty ? 'Upload' : 'Replace'}
        </button>
        <button type="button" className={`${ui.btn} border border-(--pe-edge) bg-(--pe-bar)`} onClick={() => setUi({ library: path })}>
          <Images size={18} aria-hidden />
          Library
        </button>
        <button type="button" className={`${ui.btn} border border-(--pe-edge) bg-(--pe-bar)`} onClick={() => { commit(c => removePart(c, path), { announce: 'Picture removed.' }); setActiveShot(null) }}>
          <Trash2 size={18} aria-hidden />
          Remove
        </button>
      </div>

      {empty && !upload ? (
        <div className="absolute inset-0 grid place-content-center gap-1 p-6 text-center">
          <ImagePlus size={28} aria-hidden className="mx-auto text-(--pe-pencil)" />
          <p className="m-0 text-[16px] font-bold text-(--pe-text)">Drop a picture here, paste one, or upload</p>
          <p className="m-0 text-[15px] text-(--pe-text-2)">Large pictures are made smaller before they go up.</p>
        </div>
      ) : null}

      {upload ? (
        <div className={`${ui.panel} pointer-events-auto absolute inset-x-3 top-1/2 -translate-y-1/2 p-4`} role="status" aria-live="polite">
          {upload.error ? (
            <>
              <p className="m-0 text-[15px] font-bold text-(--pe-warn)">{upload.error}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" className={ui.outline} onClick={() => retryUpload(path)}>
                  <RefreshCw size={18} aria-hidden />
                  Try again
                </button>
                <button type="button" className={ui.btn} onClick={() => setUpload(path, null)}>Dismiss</button>
              </div>
            </>
          ) : (
            <>
              <p className="m-0 text-[15px] font-bold">{upload.progress < 1 ? `Uploading, ${Math.round(upload.progress * 100)}%` : 'Finishing'}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-[2px] bg-(--pe-raise-2)">
                <div className="h-full bg-(--pe-pencil)" style={{ width: `${Math.round(upload.progress * 100)}%` }} />
              </div>
            </>
          )}
        </div>
      ) : null}

      {!empty ? (
        <div className={`${ui.panel} pointer-events-auto absolute inset-x-3 bottom-3 p-3`}>
          <label htmlFor={altId} className={ui.label}>Description</label>
          <input
            id={altId}
            className={`${ui.input} mt-1.5`}
            value={shot.alt}
            placeholder="What the picture shows, for screen readers and search"
            aria-invalid={!shot.alt.trim() || undefined}
            aria-describedby={!shot.alt.trim() ? `${altId}-note` : undefined}
            onChange={event => commit(c => setField(c, `${path}.alt`, event.target.value), { typing: `${path}.alt` })}
          />
          {!shot.alt.trim() ? (
            <p id={`${altId}-note`} className="m-0 mt-1.5 text-[15px] text-(--pe-warn)">{altIssue ?? 'Needs a description before this can be published.'}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function LinkBar({ linkPath }: { linkPath: FieldPath }) {
  const box = useBox(attr('data-pe-link', linkPath))
  const isProof = /^proofs\.\d+\.link$/.test(linkPath)
  const hrefPath = `${linkPath}.${isProof ? 'url' : 'href'}`
  const href = useEditor(s => getAt(s.doc, hrefPath) as string | undefined)
  const input = useRef<HTMLInputElement>(null)
  const related = /^related\.\d+$/.test(linkPath)

  useEffect(() => {
    const focus = () => input.current?.focus()
    window.addEventListener('pe-link-bar-focus', focus)
    return () => window.removeEventListener('pe-link-bar-focus', focus)
  }, [])

  if (!box || href === undefined) return null
  const problem = href.trim() === '' ? 'Add where this link goes.' : isSafeHref(href.trim()) ? null : 'Link to a page on this site (/page), or an https://, mailto: or tel: address.'
  const id = `pe-href-${linkPath}`

  return (
    <div data-pe-chrome className={`${ui.panel} pointer-events-auto absolute z-10 w-[min(440px,calc(100vw-24px))] p-3`} style={{ top: box.top + box.height + 8, left: Math.max(4, box.left) }}>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className={ui.label}>{isProof ? 'Site address' : 'Goes to'}</label>
          <input
            ref={input}
            id={id}
            className={`${ui.input} mt-1.5`}
            value={href}
            inputMode="url"
            spellCheck={false}
            placeholder={isProof ? 'https://' : '/page or https://'}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${id}-note` : undefined}
            onChange={event => commit(c => setField(c, hrefPath, event.target.value), { typing: hrefPath })}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === 'Escape') {
                event.preventDefault()
                setUi({ linkBar: null })
                document.querySelector<HTMLElement>(`${attr('data-pe-link', linkPath)} [data-pe-path]`)?.focus()
              }
            }}
          />
        </div>
        <button
          type="button"
          className={ui.iconBtn}
          aria-label={related ? 'Delete this related link' : 'Remove this link'}
          title={related ? 'Delete this related link' : 'Remove this link'}
          onClick={() => {
            setUi({ linkBar: null })
            if (related) {
              const item = splitItemPath(linkPath)
              if (item) commit(c => removeItem(c, item.list, item.index), { announce: 'Related link deleted.' })
            } else commit(c => removePart(c, linkPath), { announce: 'Link removed.' })
          }}
        >
          <Trash2 size={18} aria-hidden />
        </button>
        <button type="button" className={ui.iconBtn} aria-label="Close the link address" onClick={() => setUi({ linkBar: null })}>
          <X size={18} aria-hidden />
        </button>
      </div>
      {problem ? <p id={`${id}-note`} className="m-0 mt-1.5 text-[15px] text-(--pe-warn)">{problem}</p> : null}
    </div>
  )
}

/** The problem with the field being typed in, under it, while publishing problems are on show. */
function FieldNote({ path }: { path: FieldPath }) {
  const box = useBox(attr('data-pe-path', path))
  const message = useEditor(s => (s.showIssues ? s.issues.find(i => i.path === path)?.message : undefined))
  if (!box || !message) return null
  return (
    <p data-pe-chrome className="pointer-events-none absolute z-10 m-0 max-w-[40ch] rounded-[3px] border border-(--pe-warn) bg-(--pe-bar) px-2.5 py-1.5 text-[15px] font-bold text-(--pe-warn)" style={{ top: box.top + box.height + 8, left: box.left }}>
      {message}
    </p>
  )
}

function DragLayer() {
  const drag = useUi(s => s.drag)
  if (!drag) return null
  return (
    <>
      {drag.line ? (
        <div aria-hidden className="pointer-events-none absolute z-30" style={{ top: drag.line.top - 2, left: drag.line.left, width: drag.line.width }}>
          <div className="h-1 rounded-[2px] bg-(--pe-pencil)" />
          <div className="absolute -top-[5px] -left-1 size-3.5 rounded-full border-[3px] border-(--pe-pencil) bg-(--pe-bar)" />
        </div>
      ) : null}
      <div aria-hidden className={`${ui.panel} pointer-events-none absolute z-30 max-w-[320px] truncate px-3 py-2 text-[15px] font-bold`} style={{ top: drag.pointer.y + 16, left: drag.pointer.x + 16 }}>
        Moving {drag.label}
      </div>
    </>
  )
}

/** With no related links on the page there is no row to add one from, so the list gets its own button. */
function AddRelated() {
  const empty = useEditor(s => s.doc.related.length === 0)
  const box = useBox(empty ? '.lp-related' : null)
  if (!empty || !box) return null
  return (
    <button
      type="button"
      data-pe-chrome
      className={cn(HANDLE, 'absolute z-10 cursor-pointer')}
      style={{ top: box.top - 52, left: box.left }}
      onClick={() => addRow('related', 0)}
    >
      <Plus size={18} aria-hidden />
      Add a related link
    </button>
  )
}

/** Everything the editor draws over the page. It never takes space in the page's own layout. */
export function Overlay() {
  const hoverBlock = useUi(s => s.hoverBlock)
  const focusBlock = useUi(s => s.focusBlock)
  const hoverItem = useUi(s => s.hoverItem)
  const focusItem = useUi(s => s.focusItem)
  const hoverShot = useUi(s => s.hoverShot)
  const linkBar = useUi(s => s.linkBar)
  const focusField = useUi(s => s.focusField)
  const menu = useUi(s => s.menu)
  const dragging = useUi(s => s.drag !== null)
  const activeShot = useEditor(s => s.activeShot)
  useUi(s => s.tick)
  useEditor(s => s.doc)

  // A block or row whose menu is open keeps its tools while the pointer wanders off.
  const menuBlock = menu?.kind === 'block' ? menu.key : menu?.kind === 'add' ? menu.anchor : null
  const menuItem = menu?.kind === 'item' ? menu.path : null
  const blocks = [...new Set([menuBlock, focusBlock, dragging ? null : hoverBlock].filter((k): k is string => !!k))]
  const items = [...new Set([menuItem, focusItem, dragging ? null : hoverItem].filter((k): k is string => !!k))]
  const shots = [...new Set([activeShot, dragging ? null : hoverShot].filter((k): k is string => !!k))]

  return (
    <div className="pointer-events-none absolute inset-0 z-[60]">
      {blocks.map(key => <BlockTools key={key} blockKey={key} strong={key === focusBlock || key === menuBlock} />)}
      {items.map(path => <ItemTools key={path} path={path} strong={path === focusItem || path === menuItem} />)}
      {shots.map(path => <ShotTools key={path} path={path} />)}
      {linkBar ? <LinkBar linkPath={linkBar} /> : null}
      {focusField ? <FieldNote path={focusField} /> : null}
      <AddRelated />
      <DragLayer />
      <RichToolbar />
    </div>
  )
}
