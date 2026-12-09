'use client'

import { useState, type MouseEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ChevronDown, Ellipsis, ExternalLink, Eye, History, Keyboard, Monitor, Redo2, Settings2, Smartphone, Tablet, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { currentCaret } from './commands'
import { formatTime, ui, useModKey } from './chrome'
import { Menu, MenuHeading, MenuItem, MenuSeparator } from './Menu'
import { saveNow } from './save'
import { isDirty, redo, setView, togglePanel, undo, useEditor, type Device } from './store'

export type PageLink = { path: string; crumb: string }

function useStatusLine(): string {
  const status = useEditor(s => s.status)
  const stopped = useEditor(s => s.autosaveStopped)
  const hasDraft = useEditor(s => s.hasDraft)
  const savedAt = useEditor(s => s.draftSavedAt)
  if (status === 'saving') return 'Saving'
  if (status === 'signedout') return 'Signed out, not saving'
  if (stopped) return 'Not saving'
  if (status === 'unsaved') return 'Unsaved changes'
  if (status === 'error') return 'Could not save'
  if (status === 'conflict') return 'Changed in another tab'
  return hasDraft ? (savedAt ? `Draft saved ${formatTime(savedAt)}` : 'Draft saved') : 'No unpublished changes'
}

function SaveState() {
  const status = useEditor(s => s.status)
  const error = useEditor(s => s.statusError)
  const text = useStatusLine()
  const stopped = useEditor(s => s.autosaveStopped)
  const trouble = status === 'error' || status === 'conflict' || status === 'signedout' || stopped
  return (
    <div className="flex min-w-0 items-center gap-2">
      <p role="status" aria-live="polite" className={`sr-only m-0 truncate text-[15px] sm:not-sr-only ${trouble ? 'font-bold text-(--pe-warn)' : 'text-(--pe-text-2)'}`} title={error ?? undefined}>
        {text}
        {status === 'error' && error ? <span className="font-normal text-(--pe-text-2) max-lg:sr-only">. {error}</span> : null}
      </p>
      {status === 'error' || status === 'signedout' || (stopped && status !== 'saving') ? (
        <button type="button" className={cn(ui.btn, 'text-(--pe-text) underline underline-offset-4 max-sm:hidden')} onClick={() => void saveNow()} title={error ?? undefined}>
          Try again
        </button>
      ) : null}
    </div>
  )
}

function PageSwitcher({ pages }: { pages: PageLink[] }) {
  const router = useRouter()
  const path = useEditor(s => s.path)
  const crumb = useEditor(s => s.doc.crumb)
  const [open, setOpen] = useState(false)
  const [stuck, setStuck] = useState<string | null>(null)

  async function go(event: MouseEvent, href: string) {
    event.preventDefault()
    if (isDirty() && !(await saveNow())) {
      setStuck(href)
      return
    }
    setOpen(false)
    router.push(href)
  }

  return (
    <div className="relative min-w-0">
      <button
        id="pe-pages"
        type="button"
        className={cn(ui.btn, 'max-w-[46vw] -ml-1 px-2 md:max-w-[340px]')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setStuck(null)
          setOpen(!open)
        }}
      >
        <span className="truncate">{crumb.trim() || path}</span>
        <ChevronDown size={16} aria-hidden className="shrink-0" />
      </button>
      {open ? (
        <Menu label="Pages" onClose={returnFocus => { setOpen(false); if (returnFocus) document.getElementById('pe-pages')?.focus() }} style={{ top: 50, left: -4 }} className="w-80">
          {stuck ? (
            <div className="px-3 py-2">
              <p className="m-0 text-[15px] font-bold text-(--pe-warn)">This page could not be saved. If you leave, the latest changes stay in this browser and are offered back when you open the page again.</p>
              <div className="mt-2 flex gap-2">
                <MenuItem onSelect={() => { setOpen(false); router.push(stuck) }}>Leave anyway</MenuItem>
                <MenuItem onSelect={() => setStuck(null)}>Stay</MenuItem>
              </div>
            </div>
          ) : (
            <>
              <MenuHeading>Edit another page</MenuHeading>
              {pages.map(page => {
                const href = `/edit${page.path}`
                return (
                  <a
                    key={page.path}
                    href={href}
                    role="menuitem"
                    tabIndex={-1}
                    aria-current={page.path === path ? 'page' : undefined}
                    className={cn(ui.menuItem, page.path === path && 'font-bold text-(--pe-pencil)')}
                    onClick={event => (page.path === path ? (event.preventDefault(), setOpen(false)) : void go(event, href))}
                  >
                    {page.crumb}
                  </a>
                )
              })}
              <MenuSeparator />
              <a href="/dashboard/pages" role="menuitem" tabIndex={-1} className={ui.menuItem} onClick={event => void go(event, '/dashboard/pages')}>
                <ArrowLeft size={18} aria-hidden />
                All pages
              </a>
            </>
          )}
        </Menu>
      ) : null}
    </div>
  )
}

const DEVICES: { device: Device; label: string; icon: typeof Monitor }[] = [
  { device: 'desktop', label: 'Desktop', icon: Monitor },
  { device: 'tablet', label: 'Tablet', icon: Tablet },
  { device: 'phone', label: 'Phone', icon: Smartphone },
]

export function TopBar({ pages }: { pages: PageLink[] }) {
  const mod = useModKey()
  const view = useEditor(s => s.view)
  const panel = useEditor(s => s.panel)
  const canUndo = useEditor(s => s.past.length > 0)
  const canRedo = useEditor(s => s.future.length > 0)
  const path = useEditor(s => s.path)
  const toFix = useEditor(s => (s.showIssues ? s.issues.length : 0))
  const [more, setMore] = useState(false)
  const statusLine = useStatusLine()

  const live = (
    <a className={`${ui.btn} max-lg:hidden`} href={path} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={18} aria-hidden />
      Live page
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  )

  if (view.kind === 'preview') {
    return (
      <header data-pe-chrome className="fixed inset-x-0 top-0 z-[100] flex h-14 items-center gap-2 border-b border-(--pe-edge) bg-(--pe-bar) px-3">
        <button type="button" className={ui.btn} onClick={() => setView({ kind: 'edit' })}>
          <ArrowLeft size={18} aria-hidden />
          Back to editing
        </button>
        <div role="radiogroup" aria-label="Preview width" className="mx-auto flex gap-1 rounded-[3px] border border-(--pe-edge) p-1">
          {DEVICES.map(({ device, label, icon: Icon }) => (
            <button
              key={device}
              type="button"
              role="radio"
              aria-checked={view.device === device}
              className={cn(ui.btn, 'aria-checked:bg-(--pe-raise-2) aria-checked:text-(--pe-pencil)')}
              onClick={() => setView({ kind: 'preview', device })}
            >
              <Icon size={18} aria-hidden />
              <span className="hidden sm:inline">{label}</span>
              <span className="sr-only sm:hidden">{label}</span>
            </button>
          ))}
        </div>
        {live}
      </header>
    )
  }

  const tool = (id: string, label: string, icon: ReactNode, onClick: () => void, pressed?: boolean, hint?: string) => (
    <button id={id} type="button" className={`${ui.btn} max-md:hidden aria-pressed:bg-(--pe-raise-2) aria-pressed:text-(--pe-pencil)`} aria-pressed={pressed} onClick={onClick} title={hint}>
      {icon}
      <span className="hidden xl:inline">{label}</span>
      <span className="sr-only xl:hidden">{label}</span>
    </button>
  )
  const editing = view.kind === 'edit'

  return (
    <header data-pe-chrome className="fixed inset-x-0 top-0 z-[100] flex h-14 items-center gap-1 border-b border-(--pe-edge) bg-(--pe-bar) px-3 sm:gap-2">
      <PageSwitcher pages={pages} />
      <div className="min-w-0 sm:flex-1">
        <SaveState />
      </div>
      <div className="ml-auto flex items-center gap-1">
        <button type="button" className={ui.iconBtn} aria-label={`Undo (${mod} Z)`} title={`Undo (${mod} Z)`} aria-disabled={!canUndo || !editing || undefined} onClick={() => undo(currentCaret())}>
          <Undo2 size={20} aria-hidden />
        </button>
        <button type="button" className={`${ui.iconBtn} max-sm:hidden`} aria-label={`Redo (${mod} Shift Z)`} title={`Redo (${mod} Shift Z)`} aria-disabled={!canRedo || !editing || undefined} onClick={() => redo(currentCaret())}>
          <Redo2 size={20} aria-hidden />
        </button>
        <span aria-hidden className="mx-1 hidden h-6 w-px bg-(--pe-edge) md:block" />
        {tool('pe-open-settings', 'Settings', <Settings2 size={18} aria-hidden />, () => togglePanel('settings'), panel === 'settings', 'Search title, description and page name')}
        {tool('pe-open-history', 'History', <History size={18} aria-hidden />, () => togglePanel('history'), panel === 'history', 'Published versions, discard and revert')}
        {tool('pe-open-preview', 'Preview', <Eye size={18} aria-hidden />, () => setView({ kind: 'preview', device: 'desktop' }), undefined, 'See the page as visitors will, at three widths')}
        <button id="pe-open-shortcuts" type="button" className={`${ui.iconBtn} max-md:hidden`} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" aria-pressed={panel === 'shortcuts'} onClick={() => togglePanel('shortcuts')}>
          <Keyboard size={20} aria-hidden />
        </button>
        {live}
        <div className="relative md:hidden">
          <button id="pe-more" type="button" className={ui.iconBtn} aria-label="More" aria-haspopup="menu" aria-expanded={more} onClick={() => setMore(!more)}>
            <Ellipsis size={20} aria-hidden />
          </button>
          {more ? (
            <Menu label="More" onClose={returnFocus => { setMore(false); if (returnFocus) document.getElementById('pe-more')?.focus() }} style={{ top: 50, right: 0 }} className="w-64">
              <MenuHeading>{statusLine}</MenuHeading>
              <MenuItem icon={<Redo2 size={18} />} disabled={!canRedo || !editing} onSelect={() => redo(currentCaret())}>Redo</MenuItem>
              <MenuItem icon={<Settings2 size={18} />} onSelect={() => { setMore(false); togglePanel('settings') }}>Settings</MenuItem>
              <MenuItem icon={<History size={18} />} onSelect={() => { setMore(false); togglePanel('history') }}>History</MenuItem>
              <MenuItem icon={<Eye size={18} />} onSelect={() => { setMore(false); setView({ kind: 'preview', device: 'phone' }) }}>Preview</MenuItem>
              <MenuItem icon={<Keyboard size={18} />} onSelect={() => { setMore(false); togglePanel('shortcuts') }}>Keyboard shortcuts</MenuItem>
              <MenuItem icon={<ExternalLink size={18} />} onSelect={() => { setMore(false); window.open(path, '_blank', 'noopener') }}>Live page</MenuItem>
            </Menu>
          ) : null}
        </div>
        {/* With problems on show and the sheet closed, Publish says how many are left and opens the list. */}
        <button
          id="pe-open-publish"
          type="button"
          className={cn(ui.primary, 'ml-1', toFix > 0 && panel !== 'publish' && 'border border-(--pe-warn) bg-(--pe-bar) text-(--pe-warn) hover:bg-(--pe-raise) hover:brightness-100')}
          aria-pressed={panel === 'publish'}
          aria-disabled={!editing || undefined}
          aria-label={toFix > 0 && panel !== 'publish' ? `Publish. ${toFix === 1 ? 'One thing' : `${toFix} things`} to fix first. Show the list.` : undefined}
          onClick={() => editing && togglePanel('publish')}
        >
          {toFix > 0 && panel !== 'publish' ? (
            <>
              <span className="max-sm:hidden">Publish,</span> {toFix} to fix
            </>
          ) : (
            'Publish'
          )}
        </button>
      </div>
    </header>
  )
}
