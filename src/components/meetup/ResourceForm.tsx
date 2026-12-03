'use client'
import { startTransition, useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from 'react'
import { removeResourceAction, saveResourceAction } from '@/app/meet/hub/[group]/resources/actions'
import type { FormState } from '@/app/meet/hub/[group]/sign-in/actions'

const initial: FormState = { status: 'idle' }

type Layer = { value: string; label: string }
type Existing = { id: string; name: string; url: string | null; layer: string; summary: string; stack: string | null }

/**
 * Adds a resource, or changes one when `resource` is given. The page reloads its list after a save,
 * so the add form only has to clear itself.
 */
export function ResourceForm({ group, layers, resource }: { group: string; layers: Layer[]; resource?: Existing }) {
  const [state, formAction, pending] = useActionState(saveResourceAction, initial)
  const [removing, startRemove] = useTransition()
  const [removeError, setRemoveError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const p = resource ? `r-${resource.id}` : 'r-new'

  useEffect(() => {
    if (state.status === 'saved' && !resource) formRef.current?.reset()
  }, [state.at, state.status, resource])

  // Submitting by hand keeps what was typed when a save is refused. A form action would clear it.
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setRemoveError('')
    const data = new FormData(e.currentTarget)
    startTransition(() => formAction(data))
  }

  const message = removeError || (state.status !== 'idle' ? state.message ?? '' : '')

  return (
    <form ref={formRef} onSubmit={submit} className="bk-form">
      <input type="hidden" name="group" value={group} />
      {resource && <input type="hidden" name="id" value={resource.id} />}
      <div className="bk-field">
        <label className="bk-label" htmlFor={`${p}-name`}>Name</label>
        <input id={`${p}-name`} className="bk-input" name="name" required maxLength={60} autoComplete="off" defaultValue={resource?.name} />
      </div>
      <div className="bk-field">
        <label className="bk-label" htmlFor={`${p}-url`}>Link to the product</label>
        <input id={`${p}-url`} className="bk-input" name="url" type="url" inputMode="url" maxLength={500} placeholder="https://" defaultValue={resource?.url ?? ''} />
      </div>
      <div className="bk-field">
        <label className="bk-label" htmlFor={`${p}-layer`}>Where it sits in a stack</label>
        <select id={`${p}-layer`} className="bk-select" name="layer" required defaultValue={resource?.layer ?? ''}>
          {!resource && <option value="" disabled>Choose one</option>}
          {layers.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
      </div>
      <div className="bk-field">
        <label className="bk-label" htmlFor={`${p}-summary`}>What it is</label>
        <p className="bk-hint" id={`${p}-summary-hint`}>One line.</p>
        <input id={`${p}-summary`} className="bk-input" name="summary" required maxLength={200} defaultValue={resource?.summary} aria-describedby={`${p}-summary-hint`} />
      </div>
      <div className="bk-field">
        <label className="bk-label" htmlFor={`${p}-stack`}>How it fits with the rest</label>
        <p className="bk-hint" id={`${p}-stack-hint`}>What it connects to, and how you use it. Optional.</p>
        <textarea id={`${p}-stack`} className="bk-input mx-stack" name="stack" maxLength={600} defaultValue={resource?.stack ?? ''} aria-describedby={`${p}-stack-hint`} />
      </div>
      <div className="bk-status" role="status" aria-live="polite">{message}</div>
      <div className="bk-actions">
        <button className="bk-button" type="submit" disabled={pending || removing}>{pending ? 'Saving…' : resource ? 'Save' : 'Add it'}</button>
        {resource && !confirming && <button className="bk-linkbutton" type="button" onClick={() => setConfirming(true)}>Remove</button>}
        {resource && confirming && (
          <>
            <button
              className="bk-linkbutton"
              type="button"
              disabled={removing}
              onClick={() => startRemove(async () => {
                const result = await removeResourceAction(group, resource.id)
                if (!result.ok) setRemoveError(result.message ?? '')
              })}
            >
              {removing ? 'Removing…' : `Yes, remove ${resource.name}`}
            </button>
            <button className="bk-linkbutton" type="button" onClick={() => { setConfirming(false); setRemoveError('') }}>Keep it</button>
          </>
        )}
      </div>
    </form>
  )
}
