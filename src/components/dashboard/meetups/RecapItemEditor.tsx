'use client'
import { useEffect, useId, useRef, useState, useTransition } from 'react'
import { deleteRecapItemAction, saveRecapItemAction } from '@/app/dashboard/meetups/[id]/recap/actions'
import { DANGER, INPUT, PRIMARY, QUIET } from '@/components/dashboard/bookings/styles'
import type { RecapHostItemView } from '@/lib/services/meetup-recap'
import { ScreenshotUpload } from './ScreenshotUpload'

export type HostItem = RecapHostItemView
export type ItemKind = 'demo' | 'topic' | 'tool' | 'cost' | 'decision' | 'link'
/** `name` is the member's own name, the one that gets saved. `removed` only changes the option text. */
export type MemberOption = { id: string; name: string; handle: string; removed: boolean }
type Result = { ok: boolean; error?: string; id?: string }
type Link = { label: string; url: string }

type Draft = {
  memberId: string
  title: string
  body: string
  links: Link[]
  url: string
  minutes: string
  caption: string
  membersOnly: boolean
  imageMembersOnly: boolean
  heldBack: boolean
  checked: boolean
}

const NOUN: Record<ItemKind, string> = { demo: 'demo', topic: 'subject', tool: 'tool', cost: 'cost', decision: 'decision', link: 'link' }
const LABEL = 'text-sm font-medium text-[#e8e8f0]'
const TOGGLE = 'inline-flex min-h-11 items-center gap-2 text-sm text-[#e8e8f0]'
const BOX = 'h-5 w-5 shrink-0 accent-[#5a52e0]'

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function toDraft(item: HostItem | null): Draft {
  if (!item) {
    // Typed by the host, so it starts ticked. Drafted items arrive unticked from the server.
    return { memberId: '', title: '', body: '', links: [], url: '', minutes: '', caption: '', membersOnly: false, imageMembersOnly: false, heldBack: false, checked: true }
  }
  return {
    memberId: item.memberId ?? '',
    title: item.title,
    body: item.body ?? '',
    links: item.links,
    url: item.links[0]?.url ?? '',
    minutes: item.minutes ? String(item.minutes) : '',
    caption: item.caption ?? '',
    membersOnly: item.membersOnly,
    imageMembersOnly: item.imageMembersOnly,
    heldBack: item.heldBack,
    checked: item.checked,
  }
}

function payload(recapId: string, kind: ItemKind, id: string | undefined, d: Draft) {
  const links =
    kind === 'link'
      ? d.url.trim() ? [{ label: hostOf(d.url.trim()).slice(0, 40), url: d.url.trim() }] : []
      : d.links.filter(l => l.url.trim()).map(l => ({ label: (l.label.trim() || hostOf(l.url.trim())).slice(0, 40), url: l.url.trim() }))
  return {
    recapId,
    id,
    kind,
    memberId: d.memberId || null,
    title: d.title,
    body: d.body,
    links,
    minutes: kind === 'demo' && d.minutes.trim() ? d.minutes.trim() : null,
    caption: kind === 'demo' ? d.caption : '',
    membersOnly: kind === 'cost' ? false : d.membersOnly,
    imageMembersOnly: d.imageMembersOnly,
    heldBack: d.heldBack,
    checked: d.checked,
  }
}

/**
 * One recap item: a row to read and tick, which opens into its form. The tick on the row saves
 * straight away. In the form, everything saves together with Save.
 */
export function RecapItemEditor({
  recapId,
  slug,
  kind,
  item,
  members,
  imageVersion,
  storageNote,
  onImageChanged,
  canMoveUp,
  canMoveDown,
  onMove,
  open,
  onCreated,
  onCancelNew,
  announce,
}: {
  recapId: string
  slug: string
  kind: ItemKind
  item: HostItem | null
  members: MemberOption[]
  imageVersion: number
  storageNote: string | null
  onImageChanged: () => void
  canMoveUp: boolean
  canMoveDown: boolean
  onMove: (dir: -1 | 1) => Promise<Result>
  open?: boolean
  onCreated?: (id: string) => void
  onCancelNew?: () => void
  announce: (text: string) => void
}) {
  const uid = useId()
  const noun = NOUN[kind]
  const [editing, setEditing] = useState(item === null)
  const [draft, setDraft] = useState<Draft>(() => toDraft(item))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const firstField = useRef<HTMLInputElement & HTMLSelectElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (open) setEditing(true)
  }, [open])

  useEffect(() => {
    if (editing) firstField.current?.focus()
  }, [editing])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft(d => ({ ...d, [key]: value }))
  const who = item?.member?.name ?? members.find(m => m.id === draft.memberId)?.name ?? null

  const act = (key: string, task: () => Promise<Result>, done: string, after?: (r: Result) => void) => {
    setMessage('')
    setBusy(key)
    startTransition(async () => {
      const result = await task()
      setBusy(null)
      setMessage(result.ok ? done : result.error ?? 'That did not work. Try again.')
      if (result.ok) after?.(result)
    })
  }

  const save = () =>
    act('save', () => saveRecapItemAction(payload(recapId, kind, item?.id, draft)), item ? 'Saved.' : `Added the ${noun}.`, r => {
      if (!item) return r.id ? onCreated?.(r.id) : undefined
      setEditing(false)
      requestAnimationFrame(() => editButton.current?.focus())
    })

  const tickFromRow = (checked: boolean) => {
    if (!item) return
    act('tick', () => saveRecapItemAction(payload(recapId, kind, item.id, { ...toDraft(item), checked })), checked ? 'Ticked.' : 'Unticked.')
  }

  const move = (dir: -1 | 1) =>
    act(dir < 0 ? 'up' : 'down', () => onMove(dir), dir < 0 ? 'Moved up.' : 'Moved down.', () => {
      requestAnimationFrame(() => document.getElementById(`${uid}-${dir < 0 ? 'up' : 'down'}`)?.focus())
    })

  const cancel = () => {
    if (!item) return onCancelNew?.()
    setDraft(toDraft(item))
    setConfirmDelete(false)
    setEditing(false)
    setMessage('')
    requestAnimationFrame(() => editButton.current?.focus())
  }

  const meta = [
    kind === 'cost' ? who : null,
    kind === 'demo' ? [who, item?.minutes ? `${item.minutes} minutes` : null].filter(Boolean).join(' · ') : null,
    kind === 'decision' || kind === 'topic' ? item?.body : null,
    kind === 'tool' || kind === 'link' ? [item?.links[0] ? hostOf(item.links[0].url) : null, kind === 'link' ? who : null].filter(Boolean).join(' · ') : null,
    item?.membersOnly ? 'Members only' : null,
    item?.hasImage && item.imageMembersOnly ? 'Screenshot for members only' : null,
  ].filter(Boolean)

  const whoSelect = (label: string) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${uid}-who`} className={LABEL}>{label}</label>
      <select id={`${uid}-who`} ref={kind === 'cost' || kind === 'demo' ? firstField : undefined} className={`${INPUT} min-w-0`} value={draft.memberId} onChange={e => set('memberId', e.target.value)}>
        <option value="">{kind === 'link' ? 'Nobody in particular' : 'Not a member'}</option>
        {members.map(m => <option key={m.id} value={m.id}>{m.removed ? `${m.name} (removed)` : m.name}</option>)}
      </select>
    </div>
  )

  const text = (key: 'title' | 'caption' | 'minutes' | 'url' | 'body', label: string, opts: { max?: number; first?: boolean; inputMode?: 'numeric' | 'url'; hint?: string; placeholder?: string } = {}) => (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={`${uid}-${key}`} className={LABEL}>{label}</label>
      <input
        id={`${uid}-${key}`}
        ref={opts.first ? firstField : undefined}
        className={`${INPUT} w-full`}
        value={draft[key]}
        maxLength={opts.max}
        inputMode={opts.inputMode}
        type={opts.inputMode === 'url' ? 'url' : 'text'}
        placeholder={opts.placeholder}
        aria-describedby={opts.hint ? `${uid}-${key}-hint` : undefined}
        onChange={e => set(key, e.target.value)}
      />
      {opts.hint && <p id={`${uid}-${key}-hint`} className="text-sm text-[#c8c8d8]">{opts.hint}</p>}
    </div>
  )

  const area = (label: string, rows: number) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${uid}-body`} className={LABEL}>{label}</label>
      <textarea id={`${uid}-body`} rows={rows} maxLength={1200} className={`${INPUT} w-full py-2 leading-relaxed`} value={draft.body} onChange={e => set('body', e.target.value)} />
    </div>
  )

  const linksField = (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={`${LABEL} mb-1`}>Links</legend>
      {draft.links.map((l, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-[12rem_minmax(0,1fr)_auto]">
          <label className="sr-only" htmlFor={`${uid}-ll${i}`}>Link {i + 1}, label</label>
          <input id={`${uid}-ll${i}`} className={INPUT} placeholder="Label" maxLength={40} value={l.label} onChange={e => set('links', draft.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <label className="sr-only" htmlFor={`${uid}-lu${i}`}>Link {i + 1}, address</label>
          <input id={`${uid}-lu${i}`} className={INPUT} type="url" inputMode="url" placeholder="https://" maxLength={500} value={l.url} onChange={e => set('links', draft.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
          <button type="button" className={QUIET} onClick={() => set('links', draft.links.filter((_, j) => j !== i))}>
            Remove<span className="sr-only"> link {i + 1}</span>
          </button>
        </div>
      ))}
      {draft.links.length < 3 && (
        <div>
          <button type="button" className={QUIET} onClick={() => set('links', [...draft.links, { label: '', url: '' }])}>Add a link</button>
        </div>
      )}
      <p className="text-sm text-[#c8c8d8]">Up to three. A blank label shows the site’s name.</p>
    </fieldset>
  )

  const statusText = (
    <p role="status" aria-live="polite" className="text-sm text-[#e8e8f0]">{message}</p>
  )

  if (!editing && item) {
    return (
      <div className="flex flex-col gap-1 p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {kind === 'demo' && (
            <div className="aspect-[16/10] w-24 shrink-0 overflow-hidden rounded-lg bg-[#1e1e2e]">
              {item.hasImage ? (
                <img src={`/meet/${slug}/recap/image/${item.id}?v=${imageVersion}`} alt="" className="block h-full w-full object-cover object-top" />
              ) : (
                <p className="grid h-full place-items-center p-1 text-center text-sm leading-tight text-[#c8c8d8]">No screenshot</p>
              )}
            </div>
          )}
          <div className={`flex flex-1 flex-col ${kind === 'tool' ? 'min-w-32' : 'min-w-48'}`}>
            <p className="break-words font-medium text-[#e8e8f0]">{item.title}</p>
            {meta.length > 0 && <p className="break-words text-sm text-[#c8c8d8]">{meta.join(' · ')}</p>}
            {(item.heldBack || !item.checked) && (
              <p className="text-sm text-[#d9b87a]">{[item.heldBack && 'Held back', !item.checked && 'Not checked yet'].filter(Boolean).join(' · ')}</p>
            )}
          </div>
          {kind === 'cost' && <p className="ml-auto min-w-16 text-right font-semibold tabular-nums text-[#e8e8f0]">{item.body}</p>}
          <div className="flex items-center gap-2">
            <label className={TOGGLE}>
              <input type="checkbox" className={BOX} checked={item.checked} disabled={pending} onChange={e => tickFromRow(e.target.checked)} />
              {busy === 'tick' ? 'Saving' : 'Checked'}<span className="sr-only">, {item.title}</span>
            </label>
            <button ref={editButton} type="button" className={QUIET} onClick={() => setEditing(true)}>
              Edit<span className="sr-only"> {item.title}</span>
            </button>
          </div>
        </div>
        {statusText}
      </div>
    )
  }

  return (
    <form
      className="flex flex-col gap-4 p-4 sm:p-5"
      aria-label={item ? `Edit ${item.title}` : `New ${noun}`}
      onSubmit={e => {
        e.preventDefault()
        save()
      }}
    >
      <div className={kind === 'demo' ? 'flex flex-col gap-5 lg:flex-row' : 'flex flex-col gap-4'}>
        {kind === 'demo' && (
          item ? (
            <ScreenshotUpload itemId={item.id} slug={slug} title={draft.title} hasImage={item.hasImage} version={imageVersion} storageNote={storageNote} onChanged={onImageChanged} />
          ) : (
            <p className="text-sm text-[#c8c8d8] sm:w-56 sm:shrink-0">Save the demo first, then add its screenshot here.</p>
          )
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {kind === 'demo' && (
            <>
              <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)_7rem]">
                {whoSelect('Who')}
                {text('title', 'Title', { max: 120 })}
                {text('minutes', 'Minutes', { inputMode: 'numeric', max: 3 })}
              </div>
              {area('What it is', 4)}
              {text('caption', 'Caption for the screenshot', { max: 160 })}
              {linksField}
            </>
          )}
          {kind === 'tool' && (
            <>
              {text('title', 'Tool', { max: 120, first: true })}
              {linksField}
            </>
          )}
          {kind === 'cost' && (
            <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)_8rem]">
              {whoSelect('Who pays')}
              {text('title', 'What', { max: 120 })}
              {text('body', 'Amount', { max: 40, placeholder: '$20' })}
            </div>
          )}
          {kind === 'topic' && (
            <>
              {text('title', 'The subject', { max: 120, first: true })}
              {area('What was said, and by whom', 3)}
            </>
          )}
          {kind === 'decision' && (
            <>
              {text('title', 'What was agreed', { max: 120, first: true })}
              {area('The detail', 2)}
            </>
          )}
          {kind === 'link' && (
            <>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                {text('title', 'What it is', { max: 120, first: true })}
                {text('url', 'Address', { max: 500, inputMode: 'url', placeholder: 'https://' })}
              </div>
              <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
                {whoSelect('Who shared it')}
                {text('body', 'A line about it', { max: 1200 })}
              </div>
            </>
          )}
        </div>
      </div>

      <fieldset className="flex min-w-0 flex-wrap items-start gap-x-6 gap-y-1 border-t border-[#1e1e2e] pt-4">
        <legend className="sr-only">Before it goes up</legend>
        <label className={TOGGLE}>
          <input type="checkbox" className={BOX} checked={draft.checked} onChange={e => set('checked', e.target.checked)} /> Checked
        </label>
        <label className={TOGGLE}>
          <input type="checkbox" className={BOX} checked={draft.heldBack} aria-describedby={`${uid}-held`} onChange={e => set('heldBack', e.target.checked)} /> Hold back from the recap
        </label>
        {kind !== 'cost' && (
          <label className={TOGGLE}>
            <input type="checkbox" className={BOX} checked={draft.membersOnly} onChange={e => set('membersOnly', e.target.checked)} /> Members only
          </label>
        )}
        {kind === 'demo' && item?.hasImage && (
          <label className={TOGGLE}>
            <input type="checkbox" className={BOX} checked={draft.imageMembersOnly} onChange={e => set('imageMembersOnly', e.target.checked)} /> Screenshot for members only
          </label>
        )}
        <p id={`${uid}-held`} className="w-full text-sm text-[#c8c8d8]">
          A held back item stays out of every version until you untick it.{' '}
          {kind === 'cost' ? 'Costs never show on the public version.' : 'Members only items stay off the public version.'}
        </p>
      </fieldset>

      {confirmDelete && item ? (
        <div role="group" aria-labelledby={`${uid}-del`} className="flex flex-col gap-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-4 text-sm">
          <p id={`${uid}-del`} className="text-[#e8e8f0]">
            <b className="font-semibold">Remove this {noun}?</b> {kind === 'demo' && item.hasImage ? 'It goes for good, with its screenshot.' : 'It goes for good.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={DANGER} disabled={pending} autoFocus onClick={() => act('delete', () => deleteRecapItemAction(recapId, item.id), `Removed the ${noun}.`, () => announce(`Removed “${item.title}”.`))}>
              {busy === 'delete' ? 'Removing' : `Remove the ${noun}`}
            </button>
            <button type="button" className={QUIET} disabled={pending} onClick={() => setConfirmDelete(false)}>Keep</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className={PRIMARY} disabled={pending}>
            {busy === 'save' ? 'Saving' : item ? 'Save' : `Save the ${noun}`}
          </button>
          <button type="button" className={QUIET} disabled={pending} onClick={cancel}>Cancel</button>
          {item && (
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              <button id={`${uid}-up`} type="button" className={QUIET} disabled={pending || !canMoveUp} onClick={() => move(-1)}>
                {busy === 'up' ? 'Moving' : 'Move up'}
              </button>
              <button id={`${uid}-down`} type="button" className={QUIET} disabled={pending || !canMoveDown} onClick={() => move(1)}>
                {busy === 'down' ? 'Moving' : 'Move down'}
              </button>
              <button type="button" className={DANGER} disabled={pending} onClick={() => setConfirmDelete(true)}>
                Remove<span className="sr-only"> {item.title}</span>
              </button>
            </div>
          )}
        </div>
      )}
      {statusText}
    </form>
  )
}
