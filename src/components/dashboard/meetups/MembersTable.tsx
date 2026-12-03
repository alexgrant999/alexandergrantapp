'use client'
import { useEffect, useRef, useState, useTransition } from 'react'
import {
  approveMemberAction,
  removeMemberAction,
  renameMemberAction,
  restoreMemberAction,
  setHostMemberAction,
} from '@/app/dashboard/meetups/member-actions'
import { DANGER, GHOST, INPUT, PANEL, QUIET, SECTION_LABEL } from '@/components/dashboard/bookings/styles'
import type { MemberAdminRow } from '@/lib/services/meetup-hub'

type Result = { ok: boolean; error?: string }
type Where = 'members' | 'asked' | 'answered' | 'removed'
type Act = (key: string, where: Where, task: () => Promise<Result>, done: string, after?: () => void) => void

const TH = 'whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-[#c8c8d8]'
const H3 = 'text-sm font-medium text-[#e8e8f0]'
const EMPTY = `${PANEL} px-6 py-5 text-sm text-[#c8c8d8]`
const STATUS = 'text-sm text-[#e8e8f0]'
// Remove sits on every member row, so it is text until the confirm step, which is the filled danger button.
const REMOVE =
  'inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded-lg px-2 text-sm font-semibold text-red-400 underline underline-offset-4 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff] disabled:cursor-progress disabled:opacity-60'
const HINT = 'max-w-2xl text-sm text-[#c8c8d8]'

const rowKey = (r: MemberAdminRow) => r.id ?? `response-${r.responseId}`

/**
 * Who is in one group's hub, for the host. Email addresses show here because the dashboard
 * sits behind the host sign in. Nothing on this component is imported by a member page.
 */
export function MembersTable({ group, rows }: { group: { id: string; name: string }; rows: MemberAdminRow[] }) {
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState<string | null>(null)
  const [status, setStatus] = useState<{ where: Where; text: string } | null>(null)
  const [confirming, setConfirming] = useState<MemberAdminRow | null>(null)
  const confirmRef = useRef<HTMLDivElement>(null)

  const members = rows.filter(r => r.state === 'member' || r.state === 'approved')
  const asked = rows.filter(r => r.state === 'pending')
  const answered = rows.filter(r => r.state === 'candidate')
  const removed = rows.filter(r => r.state === 'removed')
  const hostSet = members.some(r => r.host)

  useEffect(() => {
    if (confirming) confirmRef.current?.focus()
  }, [confirming])

  const act: Act = (key, where, task, done, after) => {
    setStatus(null)
    setBusy(key)
    startTransition(async () => {
      const result = await task()
      setBusy(null)
      setStatus({ where, text: result.ok ? done : result.error ?? 'That did not work. Try again.' })
      if (result.ok) after?.()
    })
  }

  const statusFor = (where: Where) => (
    <p role="status" aria-live="polite" className={STATUS}>{status?.where === where ? status.text : ''}</p>
  )

  const closeConfirm = (id: string | null) => {
    setConfirming(null)
    if (id) requestAnimationFrame(() => document.getElementById(`remove-${id}`)?.focus())
  }

  const summary = members.length === 0
    ? 'Nobody yet. Add the people who came, and each gets a short email saying they can sign in.'
    : [`${members.length} ${members.length === 1 ? 'member' : 'members'}`, asked.length > 0 && `${asked.length} asked to join`].filter(Boolean).join(' · ')

  const joinTable = (list: MemberAdminRow[], where: 'asked' | 'answered') => (
    <div className={`${PANEL} relative overflow-x-auto`}>
      {/* Fixed columns, so the Asked to join and Answered a poll tables line up when both are showing. */}
      <table className="w-full min-w-[62rem] table-fixed text-sm">
        <colgroup>
          <col className="w-40" />
          <col />
          <col className="w-56" />
          <col className="w-68" />
          <col className="w-48" />
        </colgroup>
        <thead>
          <tr className="border-b border-[#1e1e2e]">
            <th scope="col" className={TH}>Name on the poll</th>
            <th scope="col" className={TH}>Answered</th>
            <th scope="col" className={TH}>Email</th>
            <th scope="col" className={TH}>Display name</th>
            <th scope="col" className="px-2 py-3"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {list.map(r => <JoinRow key={rowKey(r)} row={r} where={where} groupId={group.id} act={act} busy={busy} pending={pending} />)}
        </tbody>
      </table>
    </div>
  )

  return (
    <section aria-labelledby={`hub-${group.id}`} className="flex max-w-5xl flex-col gap-8">
      <div>
        <h2 id={`hub-${group.id}`} className={SECTION_LABEL}>{group.name}: who’s in the hub</h2>
        <p className="mt-2 text-sm text-[#c8c8d8]">{summary}</p>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className={H3}>Members</h3>
        {members.length === 0 ? (
          <p className={EMPTY}>Nobody yet.</p>
        ) : (
          <div className={`${PANEL} relative overflow-x-auto`}>
            <table className="w-full min-w-[56rem] text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2e]">
                  <th scope="col" className={TH}>Display name</th>
                  <th scope="col" className={TH}>Page</th>
                  <th scope="col" className={TH}>Email</th>
                  <th scope="col" className={TH}>Signed in</th>
                  <th scope="col" className="px-2 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {members.map(r => (
                  <MemberRow
                    key={rowKey(r)}
                    row={r}
                    isHost={r.host}
                    canClaimHost={!hostSet}
                    onRemove={() => setConfirming(r)}
                    onThisIsMe={() => r.id && act(`host-${r.id}`, 'members', () => setHostMemberAction(group.id, r.id as string), `Marked ${r.name} as you.`)}
                    act={act}
                    busy={busy}
                    pending={pending}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {confirming && confirming.id && (
          <div ref={confirmRef} tabIndex={-1} role="group" aria-labelledby="remove-question" className="flex flex-col gap-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#8b85ff]">
            <p id="remove-question" className="text-[#e8e8f0]">
              <b className="font-semibold">Remove {confirming.name}?</b> {confirming.name} is signed out everywhere straight away and can’t sign in again, even from a new poll answer. You can restore {confirming.name} from Removed.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={DANGER}
                disabled={pending}
                onClick={() => {
                  const target = confirming
                  act(`remove-${target.id}`, 'members', () => removeMemberAction(target.id as string), `Removed ${target.name}. They’re under Removed if you change your mind.`, () => setConfirming(null))
                }}
              >
                {busy === `remove-${confirming.id}` ? 'Removing' : `Remove ${confirming.name}`}
              </button>
              <button type="button" className={QUIET} disabled={pending} onClick={() => closeConfirm(confirming.id)}>Keep</button>
            </div>
          </div>
        )}
        {statusFor('members')}
        <p className={HINT}>
          {hostSet
            ? 'Changing a name or page address changes it everywhere on the hub. Host marks your own row.'
            : 'Changing a name or page address changes it everywhere on the hub. Press This is me on your own row, once, so the hub knows which member is you.'}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className={H3}>Asked to join</h3>
        {asked.length === 0 ? <p className={EMPTY}>Nobody waiting.</p> : joinTable(asked, 'asked')}
        {statusFor('asked')}
        <p className={HINT}>
          They asked for a sign in link with an email from a poll answer. Nothing was sent. You got one text, and they saw the same message anyone sees. Dismiss moves them to Removed without telling them.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className={H3}>Answered a poll, not added</h3>
        {answered.length === 0 ? (
          <p className={EMPTY}>Nobody. Everyone with an email on a poll answer is either in, waiting, or removed.</p>
        ) : (
          joinTable(answered, 'answered')
        )}
        {statusFor('answered')}
        <p className={HINT}>Everyone who answered a poll with an email and has no row yet. Fix the display name before you add them. It’s what everyone sees.</p>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className={H3}>Removed</h3>
        {removed.length === 0 ? (
          <p className={EMPTY}>Nobody. Someone you remove or dismiss stays off the hub, even if they answer another poll with the same email. Restore brings them back.</p>
        ) : (
          <div className={`${PANEL} relative overflow-x-auto`}>
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="border-b border-[#1e1e2e]">
                  <th scope="col" className={TH}>Name</th>
                  <th scope="col" className={TH}>Email</th>
                  <th scope="col" className="px-2 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {removed.map(r => (
                  <tr key={rowKey(r)} className="border-b border-[#1e1e2e] last:border-0">
                    <th scope="row" className="px-4 py-3 text-left align-middle font-medium text-[#e8e8f0]">{r.name}</th>
                    <td className="px-4 py-3 align-middle text-[#c8c8d8]">{r.email}</td>
                    <td className="px-2 py-2 text-right align-middle">
                      <button
                        type="button"
                        className={GHOST}
                        disabled={pending || !r.id}
                        onClick={() => r.id && act(`restore-${r.id}`, 'removed', () => restoreMemberAction(r.id as string), `Restored ${r.name}.`)}
                      >
                        {busy === `restore-${r.id}` ? 'Restoring' : <>Restore<span className="sr-only"> {r.name}</span></>}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {statusFor('removed')}
      </div>
    </section>
  )
}

function JoinRow({ row, where, groupId, act, busy, pending }: { row: MemberAdminRow; where: 'asked' | 'answered'; groupId: string; act: Act; busy: string | null; pending: boolean }) {
  const key = rowKey(row)
  const [name, setName] = useState(row.name)
  const [sendWelcome, setSendWelcome] = useState(true)
  const verb = where === 'asked' ? 'Approve' : 'Add'

  return (
    <tr className="border-b border-[#1e1e2e] last:border-0">
      <th scope="row" className="break-words px-4 py-3 text-left align-middle font-medium text-[#e8e8f0]">{row.name}</th>
      <td className="px-4 py-3 align-middle text-[#c8c8d8]">{row.sessions.length > 0 ? row.sessions.join(', ') : 'No session yet'}</td>
      <td className="break-all px-4 py-3 align-middle text-[#c8c8d8]">{row.email}</td>
      <td className="px-4 py-2 align-middle">
        <label className="sr-only" htmlFor={`name-${key}`}>Display name for {row.name}</label>
        <input id={`name-${key}`} className={`${INPUT} w-44`} value={name} maxLength={60} onChange={e => setName(e.target.value)} />
        <label className="flex min-h-11 items-center gap-2 whitespace-nowrap text-[#e8e8f0]">
          <input type="checkbox" className="h-5 w-5 accent-[#5a52e0]" checked={sendWelcome} onChange={e => setSendWelcome(e.target.checked)} />
          Send “You’ve been added”<span className="sr-only"> to {row.name}</span>
        </label>
      </td>
      <td className="px-2 py-2 align-middle">
        <div className="flex flex-nowrap gap-2">
          <button
            type="button"
            className={GHOST}
            disabled={pending}
            onClick={() =>
              act(
                `add-${key}`,
                where,
                () => approveMemberAction({ groupId, ...(row.id ? { memberId: row.id } : { responseId: row.responseId }), name, sendWelcome }),
                sendWelcome ? `Added ${name.trim()}. They’ll get an email saying they can sign in.` : `Added ${name.trim()}. No email was sent.`,
              )
            }
          >
            {busy === `add-${key}` ? (where === 'asked' ? 'Approving' : 'Adding') : <>{verb}<span className="sr-only"> {row.name}</span></>}
          </button>
          {where === 'asked' && row.id && (
            <button
              type="button"
              className={QUIET}
              disabled={pending}
              onClick={() => act(`dismiss-${key}`, 'asked', () => removeMemberAction(row.id as string), `${row.name} is under Removed. Nothing was sent to them.`)}
            >
              {busy === `dismiss-${key}` ? 'Moving' : <>Dismiss<span className="sr-only"> {row.name}</span></>}
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}

function MemberRow({
  row,
  isHost,
  canClaimHost,
  onRemove,
  onThisIsMe,
  act,
  busy,
  pending,
}: {
  row: MemberAdminRow
  isHost: boolean
  canClaimHost: boolean
  onRemove: () => void
  onThisIsMe: () => void
  act: Act
  busy: string | null
  pending: boolean
}) {
  const key = rowKey(row)
  const [name, setName] = useState(row.name)
  const [handle, setHandle] = useState(row.handle ?? '')
  const dirty = name !== row.name || handle !== (row.handle ?? '')

  return (
    <tr className="border-b border-[#1e1e2e] last:border-0">
      <td className="px-4 py-2 align-middle">
        <label className="sr-only" htmlFor={`name-${key}`}>Display name for {row.name}</label>
        <input id={`name-${key}`} className={`${INPUT} w-36`} value={name} maxLength={60} onChange={e => setName(e.target.value)} />
      </td>
      <td className="px-4 py-2 align-middle">
        <div className="flex items-center gap-1 text-[#c8c8d8]">
          <span aria-hidden="true">/members/</span>
          <label className="sr-only" htmlFor={`handle-${key}`}>Page address for {row.name}</label>
          <input id={`handle-${key}`} className={`${INPUT} w-28`} value={handle} maxLength={30} autoCapitalize="none" spellCheck={false} onChange={e => setHandle(e.target.value)} />
        </div>
      </td>
      <td className="px-4 py-3 align-middle text-[#c8c8d8]">
        <a className="underline-offset-2 hover:underline" href={`mailto:${row.email}`}>{row.email}</a>
      </td>
      <td className="px-4 py-3 align-middle text-[#c8c8d8]">{row.state === 'member' ? 'Yes' : 'Not yet'}</td>
      <td className="px-2 py-2 align-middle">
        <div className="flex flex-nowrap gap-2">
          <button
            type="button"
            className={GHOST}
            disabled={pending || !dirty || !row.id}
            onClick={() =>
              act(
                `save-${key}`,
                'members',
                () => renameMemberAction({ memberId: row.id, name, handle }),
                `Saved. ${name.trim()}’s name and page address are updated everywhere on the hub.`,
                () => {
                  setName(name.trim())
                  setHandle(handle.trim().toLowerCase())
                },
              )
            }
          >
            {busy === `save-${key}` ? 'Saving' : <>Save<span className="sr-only"> {row.name}</span></>}
          </button>
          {isHost ? (
            <span className="inline-flex min-h-11 items-center px-2 text-sm text-[#c8c8d8]">Host</span>
          ) : (
            <>
              <button id={`remove-${row.id}`} type="button" className={REMOVE} disabled={pending} onClick={onRemove}>
                Remove<span className="sr-only"> {row.name}</span>
              </button>
              {canClaimHost && (
                <button type="button" className={QUIET} disabled={pending} onClick={onThisIsMe}>
                  {busy === `host-${row.id}` ? 'Saving' : <>This is me<span className="sr-only">, {row.name}</span></>}
                </button>
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  )
}
