'use client'
import { useId, useState, useTransition } from 'react'
import { reorderRecapItemsAction, saveRecapAction, saveRecapItemAction } from '@/app/dashboard/meetups/[id]/recap/actions'
import { GHOST, INPUT, PANEL, QUIET, SECTION_LABEL } from '@/components/dashboard/bookings/styles'
import type { RecapHostView } from '@/lib/services/meetup-recap'
import { PublishPanel, type AttendeeInput } from './PublishPanel'
import { RecapItemEditor, type HostItem, type ItemKind, type MemberOption } from './RecapItemEditor'

type AttendeeRow = { key: number; memberId: string; name: string; note: string }

const KINDS: { kind: ItemKind; heading: string; add: string; hint?: string; empty: string }[] = [
  { kind: 'demo', heading: 'Demos, in the order they ran', add: 'Add a demo', empty: 'No demos yet.', hint: 'Each demo gets one screenshot, added after you save it.' },
  { kind: 'topic', heading: 'What we talked about', add: 'Add a subject', empty: 'No subjects yet.', hint: 'The things the room got into, apart from the demos. Keep each one to a sentence or two.' },
  { kind: 'tool', heading: 'Tools named', add: 'Add a tool', empty: 'No tools yet.', hint: 'One per tool, in the order you want them read. The recap shows them as one line of names.' },
  { kind: 'cost', heading: 'What people pay', add: 'Add a cost', empty: 'No costs yet.', hint: 'As said on the call. Check each figure with the person who pays it before it goes up.' },
  { kind: 'decision', heading: 'What was agreed', add: 'Add a decision', empty: 'Nothing agreed yet.' },
  { kind: 'link', heading: 'Links shared', add: 'Add a link', empty: 'No links yet.' },
]

const LABEL = 'text-sm font-medium text-[#e8e8f0]'

function toInput(rows: AttendeeRow[], members: MemberOption[]): AttendeeInput[] {
  return rows
    .filter(r => r.memberId || r.name.trim())
    .map(r => {
      const note = r.note.trim() || undefined
      if (!r.memberId) return { name: r.name.trim(), note }
      return { memberId: r.memberId, name: members.find(m => m.id === r.memberId)?.name ?? r.name.trim(), note }
    })
}

/**
 * The host's recap editor: the summary and who came, then each kind of item, then the publish
 * panel. Every item saves on its own, so a half finished one never holds the others back.
 */
export function RecapEditor({
  recap,
  members,
  recapUrl,
  zone,
  renderedAt,
  storageNote,
}: {
  recap: RecapHostView
  members: MemberOption[]
  recapUrl: string
  zone: string
  renderedAt: number
  storageNote: string | null
}) {
  const [base] = useState(renderedAt)
  const [bumps, setBumps] = useState<Record<string, number>>({})
  const [adding, setAdding] = useState<ItemKind[]>([])
  const [justCreated, setJustCreated] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const items = [...recap.items].sort((a, b) => a.position - b.position)
  const savedAttendees = toInput(recap.attendees.map((a, i) => ({ key: i, memberId: a.memberId ?? '', name: a.name, note: a.note ?? '' })), members)

  const counts = {
    demo: items.filter(i => i.kind === 'demo').length,
    topic: items.filter(i => i.kind === 'topic').length,
    tool: items.filter(i => i.kind === 'tool').length,
    cost: items.filter(i => i.kind === 'cost').length,
    decision: items.filter(i => i.kind === 'decision').length,
    link: items.filter(i => i.kind === 'link').length,
    held: recap.heldBackCount,
  }
  const shown = [...new Set([...recap.attendees.map(a => a.name), ...items.filter(i => !i.heldBack && i.member).map(i => i.member?.name ?? '')])].filter(Boolean)

  const move = (item: HostItem, dir: -1 | 1) => {
    const same = items.filter(i => i.kind === item.kind)
    const neighbour = same[same.findIndex(i => i.id === item.id) + dir]
    if (!neighbour) return Promise.resolve({ ok: false, error: 'It is already at that end.' })
    const ids = items.map(i => i.id)
    const a = ids.indexOf(item.id)
    const b = ids.indexOf(neighbour.id)
    ;[ids[a], ids[b]] = [ids[b], ids[a]]
    return reorderRecapItemsAction(recap.id, ids)
  }

  return (
    // relative: the sr-only spans are absolutely placed, and without a positioned ancestor here they
    // escape the dashboard's scrolling main and widen the whole page on a narrow screen.
    <div className="relative grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-10">
        <p role="status" aria-live="polite" className="sr-only">{announcement}</p>

        <SummarySection recap={recap} members={members} saved={savedAttendees} />

        {KINDS.map(({ kind, heading, add, hint, empty }) => {
          const list = items.filter(i => i.kind === kind)
          const open = adding.includes(kind)
          const editor = (item: HostItem | null, idx: number) => (
            <RecapItemEditor
              recapId={recap.id}
              slug={recap.slug}
              kind={kind}
              item={item}
              members={members}
              imageVersion={base + (item ? bumps[item.id] ?? 0 : 0)}
              storageNote={storageNote}
              onImageChanged={() => item && setBumps(v => ({ ...v, [item.id]: (v[item.id] ?? 0) + 1 }))}
              canMoveUp={idx > 0}
              canMoveDown={idx < list.length - 1}
              onMove={dir => (item ? move(item, dir) : Promise.resolve({ ok: false }))}
              open={item !== null && item.id === justCreated}
              onCreated={id => {
                setAdding(a => a.filter(k => k !== kind))
                setAnnouncement(`Added the ${kind}.`)
                if (kind === 'demo') setJustCreated(id)
                else requestAnimationFrame(() => document.getElementById(`add-${kind}`)?.focus())
              }}
              onCancelNew={() => {
                setAdding(a => a.filter(k => k !== kind))
                requestAnimationFrame(() => document.getElementById(`add-${kind}`)?.focus())
              }}
              announce={setAnnouncement}
            />
          )
          return (
            <section key={kind} aria-labelledby={`${kind}-heading`} className="flex flex-col gap-3">
              <div>
                <h2 id={`${kind}-heading`} className={SECTION_LABEL}>{heading}</h2>
                {hint && <p className="mt-2 max-w-2xl text-sm text-[#c8c8d8]">{hint}</p>}
              </div>
              {kind === 'demo' ? (
                <>
                  {list.map((item, idx) => <div key={item.id} className={PANEL}>{editor(item, idx)}</div>)}
                  {list.length === 0 && !open && <p className={`${PANEL} px-6 py-5 text-sm text-[#c8c8d8]`}>{empty}</p>}
                  {open && <div className={PANEL}>{editor(null, list.length)}</div>}
                </>
              ) : kind === 'tool' ? (
                // Tools are short names, so they sit two to a row from lg up: a dense index, unlike the ruled rows around it.
                <ul className="grid gap-px overflow-hidden rounded-2xl border border-[#1e1e2e] bg-[#1e1e2e] lg:grid-cols-2">
                  {list.map((item, idx) => (
                    <li key={item.id} className={`bg-[#16161f] ${idx === list.length - 1 && list.length % 2 === 1 ? 'lg:col-span-2' : ''}`}>{editor(item, idx)}</li>
                  ))}
                  {list.length === 0 && !open && <li className="bg-[#16161f] px-6 py-5 text-sm text-[#c8c8d8] lg:col-span-2">{empty}</li>}
                  {open && <li className="bg-[#16161f] lg:col-span-2">{editor(null, list.length)}</li>}
                </ul>
              ) : (
                <ul className={`${PANEL} divide-y divide-[#1e1e2e]`}>
                  {list.map((item, idx) => <li key={item.id}>{editor(item, idx)}</li>)}
                  {list.length === 0 && !open && <li className="px-6 py-5 text-sm text-[#c8c8d8]">{empty}</li>}
                  {open && <li>{editor(null, list.length)}</li>}
                </ul>
              )}
              <div className="flex flex-wrap items-start gap-3">
                {!open && (
                  <button id={`add-${kind}`} type="button" className={GHOST} onClick={() => setAdding(a => [...a, kind])}>{add}</button>
                )}
              </div>
              {kind === 'tool' && <AddTools recapId={recap.id} announce={setAnnouncement} />}
            </section>
          )
        })}
      </div>

      <aside className="flex flex-col gap-4 self-start" aria-labelledby="publish-heading">
        <PublishPanel recap={recap} attendees={savedAttendees} counts={counts} shown={shown} recapUrl={recapUrl} zone={zone} />
      </aside>
    </div>
  )
}

function SummarySection({ recap, members, saved }: { recap: RecapHostView; members: MemberOption[]; saved: AttendeeInput[] }) {
  const uid = useId()
  const [summary, setSummary] = useState(recap.summary)
  const [rows, setRows] = useState<AttendeeRow[]>(() => saved.map((a, i) => ({ key: i, memberId: a.memberId ?? '', name: a.name, note: a.note ?? '' })))
  const [nextKey, setNextKey] = useState(saved.length)
  const [message, setMessage] = useState('')
  const [pending, startTransition] = useTransition()

  const input = toInput(rows, members)
  const dirty = summary.trim() !== recap.summary.trim() || JSON.stringify(input) !== JSON.stringify(saved)
  const missing = members.filter(m => !m.removed && !rows.some(r => r.memberId === m.id))

  const addRows = (fresh: Omit<AttendeeRow, 'key'>[]) => {
    setRows(r => [...r, ...fresh.map((f, i) => ({ ...f, key: nextKey + i }))])
    setNextKey(k => k + fresh.length)
  }
  const update = (key: number, patch: Partial<AttendeeRow>) => setRows(r => r.map(x => (x.key === key ? { ...x, ...patch } : x)))

  const save = () => {
    if (rows.some(r => !r.memberId && !r.name.trim() && r.note.trim())) return setMessage('Give each person a name, or remove the empty row.')
    setMessage('')
    startTransition(async () => {
      const result = await saveRecapAction({ pollId: recap.pollId, summary, attendees: input, visibility: recap.visibility, publicConfirmed: false })
      setMessage(result.ok ? 'Saved.' : result.error ?? 'That did not save. Try again.')
    })
  }

  return (
    <section aria-labelledby="summary-heading">
      <h2 id="summary-heading" className={`${SECTION_LABEL} mb-4`}>Summary and who came</h2>
      <form
        className={`${PANEL} flex min-w-0 flex-col gap-6 p-4 sm:p-6`}
        onSubmit={e => {
          e.preventDefault()
          save()
        }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-summary`} className={LABEL}>The first lines of the recap</label>
          <textarea
            id={`${uid}-summary`}
            rows={3}
            maxLength={2000}
            className={`${INPUT} w-full py-2 leading-relaxed`}
            value={summary}
            aria-describedby={`${uid}-summary-hint`}
            onChange={e => setSummary(e.target.value)}
          />
          <p id={`${uid}-summary-hint`} className="max-w-2xl text-sm text-[#c8c8d8]">If the recap goes public, visitors read this too, so write it to make sense without the costs.</p>
        </div>

        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className={`${LABEL} mb-1`}>Who came</legend>
          {rows.length === 0 && <p className="text-sm text-[#c8c8d8]">Nobody listed yet.</p>}
          {rows.map((r, i) => (
            <div key={r.key} className="grid grid-cols-[minmax(0,1fr)] gap-2 border-b border-[#1e1e2e] pb-3 sm:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1fr)_auto] sm:border-0 sm:pb-0">
              <label className="sr-only" htmlFor={`${uid}-who-${r.key}`}>Person {i + 1}</label>
              <select id={`${uid}-who-${r.key}`} className={`${INPUT} w-full min-w-0`} value={r.memberId} onChange={e => update(r.key, { memberId: e.target.value })}>
                <option value="">Not a member</option>
                {members.map(m => <option key={m.id} value={m.id}>{m.removed ? `${m.name} (removed)` : m.name}</option>)}
              </select>
              {r.memberId ? (
                <p className="hidden min-h-11 items-center text-sm text-[#c8c8d8] sm:flex">Links to their page</p>
              ) : (
                <>
                  <label className="sr-only" htmlFor={`${uid}-name-${r.key}`}>Person {i + 1}, name</label>
                  <input id={`${uid}-name-${r.key}`} className={`${INPUT} w-full min-w-0`} placeholder="Name" maxLength={60} value={r.name} onChange={e => update(r.key, { name: e.target.value })} />
                </>
              )}
              <label className="sr-only" htmlFor={`${uid}-note-${r.key}`}>Person {i + 1}, note</label>
              <input id={`${uid}-note-${r.key}`} className={`${INPUT} w-full min-w-0`} placeholder="A note, like Took notes" maxLength={80} value={r.note} onChange={e => update(r.key, { note: e.target.value })} />
              <button type="button" className={`${QUIET} justify-self-start`} onClick={() => setRows(x => x.filter(y => y.key !== r.key))}>
                Remove<span className="sr-only"> person {i + 1}</span>
              </button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={QUIET} onClick={() => addRows([{ memberId: '', name: '', note: '' }])}>Add someone</button>
            {missing.length > 0 && (
              <button type="button" className={QUIET} onClick={() => addRows(missing.map(m => ({ memberId: m.id, name: m.name, note: '' })))}>
                Add every member not listed
              </button>
            )}
          </div>
          <p className="max-w-2xl text-sm text-[#c8c8d8]">Anyone who isn’t a member, like the note taker, goes in by name only.</p>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={GHOST} disabled={pending || !dirty}>{pending ? 'Saving' : 'Save the summary'}</button>
          {dirty && !pending && <p className="text-sm text-[#d9b87a]">Not saved yet</p>}
          <p role="status" aria-live="polite" className="text-sm text-[#e8e8f0]">{message}</p>
        </div>
      </form>
    </section>
  )
}

function AddTools({ recapId, announce }: { recapId: string; announce: (text: string) => void }) {
  const uid = useId()
  const [value, setValue] = useState('')
  const [message, setMessage] = useState('')
  const [pending, startTransition] = useTransition()

  const add = () => {
    const names = [...new Set(value.split(',').map(n => n.trim()).filter(Boolean))]
    if (names.length === 0) return setMessage('Type at least one tool name.')
    if (names.some(n => n.length > 120)) return setMessage('Each tool name needs to be under 120 characters.')
    setMessage('')
    startTransition(async () => {
      let added = 0
      for (const title of names) {
        const result = await saveRecapItemAction({
          recapId, kind: 'tool', memberId: null, title, body: '', links: [], minutes: null, caption: '', membersOnly: false, imageMembersOnly: false, heldBack: false, checked: true,
        })
        if (!result.ok) {
          setMessage(`Added ${added} of ${names.length}. ${result.error ?? 'The rest did not save.'}`)
          setValue(names.slice(added).join(', '))
          return
        }
        added++
      }
      setValue('')
      setMessage('')
      announce(`Added ${added} ${added === 1 ? 'tool' : 'tools'}.`)
    })
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={e => {
        e.preventDefault()
        add()
      }}
    >
      <label htmlFor={`${uid}-tools`} className={LABEL}>Or add several at once, separated by commas</label>
      <div className="flex flex-wrap gap-2">
        <input id={`${uid}-tools`} className={`${INPUT} min-w-0 flex-1 basis-64`} placeholder="Claude Code, Cursor, n8n" value={value} onChange={e => setValue(e.target.value)} />
        <button type="submit" className={GHOST} disabled={pending}>{pending ? 'Adding' : 'Add them'}</button>
      </div>
      <p role="status" aria-live="polite" className="text-sm text-[#e8e8f0]">{message}</p>
    </form>
  )
}
