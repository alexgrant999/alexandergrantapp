'use client'
import { useEffect, useState } from 'react'

/**
 * A ready-written invite an attendee can pass on. Their first name goes on the link
 * as ?from=, so the page greets their guest with it and Alex sees who brought whom.
 */
export function InvitePanel({ url, title, when, ownName }: { url: string; title: string; when: string; ownName: string }) {
  const [name, setName] = useState(ownName)
  const [status, setStatus] = useState('')
  const [canShare, setCanShare] = useState(false)

  useEffect(() => {
    setCanShare(typeof navigator.share === 'function')
  }, [])

  const from = name.trim().slice(0, 30)
  const link = from ? `${url}?from=${encodeURIComponent(from)}` : url
  const message = `I’m going to ${title}. It’s an hour online for people who run AI agents all day: three short demos on real screens and one good conversation, no slides. ${when}. I thought you’d get something out of it. The plan and a seat are here: ${link}`

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setStatus(done)
    } catch {
      setStatus('That didn’t copy. Select the text above and copy it by hand.')
    }
  }

  const share = async () => {
    try {
      await navigator.share({ title, text: message })
    } catch {
      // Closing the share sheet is not an error.
    }
  }

  return (
    <div className="ms-invite">
      <div className="bk-field">
        <label className="bk-label" htmlFor="ms-from">Your first name</label>
        <p className="bk-hint" id="ms-from-hint">It goes on the link, so they see who asked them.</p>
        <input id="ms-from" className="bk-input" value={name} onChange={e => setName(e.target.value)} maxLength={30} autoComplete="given-name" aria-describedby="ms-from-hint" />
      </div>
      <p className="ms-invite-text">{message}</p>
      <div className="bk-actions">
        <button type="button" className="bk-button" onClick={() => copy(message, 'Copied. Paste it wherever you talk to them.')}>Copy the invite</button>
        {canShare && <button type="button" className="bk-linkbutton" onClick={share}>Share it</button>}
        <button type="button" className="bk-linkbutton" onClick={() => copy(link, 'Link copied.')}>Copy only the link</button>
      </div>
      <p className="ms-links">
        <a className="bk-textlink" href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`}>Email it</a>
        <a className="bk-textlink" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          WhatsApp<span className="sr-only"> (opens in a new tab)</span>
        </a>
        <a className="bk-textlink" href={`sms:?&body=${encodeURIComponent(message)}`}>Text message</a>
      </p>
      <p className="bk-status" role="status">{status}</p>
    </div>
  )
}
