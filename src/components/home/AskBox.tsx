'use client'
import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { sendGAEvent } from '@next/third-parties/google'
import { ASK_MAX_CHARS, ASK_MAX_USER_TURNS, type AskMessage } from '@/lib/validators/ask'
import { HANDOFF_KEY } from '@/components/site-report/SiteReport'

const FALLBACK_ERROR = 'That did not go through.'

const ADDRESS = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i

/** The first web address in what the visitor wrote, if there is one. */
function addressIn(text: string): string | null {
  return text.split(/\s+/).map(word => word.replace(/[.,;:!?)]+$/, '')).find(word => ADDRESS.test(word)) ?? null
}

// This box cannot read a website, the site report can. Hand the address over and start it there.
function readSite(address: string) {
  sendGAEvent('event', 'ask_to_site_report')
  window.sessionStorage.setItem(HANDOFF_KEY, address)
  window.location.assign('/site-report')
}

// Each word gets its own span so it can arrive warm and cool to the reading colour. Still plain text: nothing is parsed or linked.
function Words({ text }: { text: string }) {
  return text.split(/(\s+)/).map((part, n) => <span key={n} className={/^\s*$/.test(part) ? undefined : 'w'}>{part}</span>)
}

// A fixed link the page adds under a finished reply. The reply itself stays plain text.
function TalkLink() {
  return <a href="/book?source=ask">Talk this through with Alex</a>
}

function ReadLink({ address }: { address: string | null }) {
  if (!address) return null
  return <p className="ask-read"><button type="button" onClick={() => readSite(address)}>Read {address.replace(/^https?:\/\//i, '').replace(/\/$/, '')} in the free site report</button></p>
}

// The visitor writes what they sell and what is stuck, and a reply is written back underneath, in the one lit field in the hero.
export function AskBox() {
  const [messages, setMessages] = useState<AskMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)
  const fullRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => () => abort.current?.abort(), [])

  const turns = messages.filter(m => m.role === 'user').length
  const full = turns >= ASK_MAX_USER_TURNS && !busy
  // Read out once, in full. The visible reply arrives word by word, which a live region would read in fragments.
  const last = messages.at(-1)
  const announcement = busy ? 'Writing back.' : !error && last?.role === 'assistant' && last.content ? `Reply: ${last.content}` : ''

  // The form unmounts on the last turn, which drops focus to the page. Keep the reader's place.
  useEffect(() => {
    if (full && document.activeElement === document.body) fullRef.current?.focus()
  }, [full])

  async function send() {
    const text = draft.trim()
    if (!text || busy || turns >= ASK_MAX_USER_TURNS) return
    if (ADDRESS.test(text)) return readSite(text)
    if (turns === 0) sendGAEvent('event', 'ask_submit')

    const history: AskMessage[] = [...messages, { role: 'user', content: text }]
    setMessages([...history, { role: 'assistant', content: '' }])
    setDraft('')
    setError('')
    setBusy(true)

    const controller = new AbortController()
    abort.current = controller
    let reply = ''
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal,
      })
      if (!res.ok || !res.body) {
        const body: unknown = await res.json().catch(() => null)
        const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : FALLBACK_ERROR
        throw new Error(message)
      }
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        reply += decoder.decode(value, { stream: true })
        setMessages([...history, { role: 'assistant', content: reply }])
      }
      if (!reply.trim()) throw new Error(FALLBACK_ERROR)
    } catch (e) {
      if (controller.signal.aborted) return
      // A reply that broke off part way stays on the page. One that never started hands the visitor their words back.
      if (reply.trim()) {
        setMessages([...history, { role: 'assistant', content: reply }])
      } else {
        setMessages(messages)
        setDraft(text)
      }
      setError(e instanceof Error && e.message && e.name !== 'TypeError' ? e.message : FALLBACK_ERROR)
    } finally {
      setBusy(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void send()
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    void send()
  }

  return (
    <div className="ask" id="ask">
      <div className="ask-notes">
        {messages.map((m, n) => m.role === 'user'
          ? <p className="ask-q" key={n}><span className="sr-only">You wrote: </span>{m.content}</p>
          : <Fragment key={n}>
              <p className="ask-a"><span className="sr-only">Reply: </span>{m.content ? <Words text={m.content} /> : <span className="ask-wait">Writing back</span>}</p>
              {m.content && !(busy && n === messages.length - 1) && (
                <>
                  <ReadLink address={addressIn(messages[n - 1]?.content ?? '')} />
                  <p className="ask-read"><TalkLink /></p>
                </>
              )}
            </Fragment>)}
      </div>
      <p className="sr-only" aria-live="polite">{announcement}</p>
      {!full && (
        <form onSubmit={onSubmit}>
          <label className="ask-label" htmlFor="ask-input">{turns === 0 ? 'What do you sell, and what isn’t working?' : 'Write back'}</label>
          <div className="ask-field">
            <textarea
              id="ask-input"
              className="ask-input"
              rows={1}
              maxLength={ASK_MAX_CHARS}
              placeholder={turns === 0 ? 'Two pottery studios, weekday classes half empty.' : ''}
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              aria-describedby="ask-note"
            />
            <button type="submit" className="ask-send" aria-disabled={busy || !draft.trim() || undefined}>{busy ? 'Writing back' : 'Ask'}</button>
          </div>
          <p className="ask-note" id="ask-note">{turns === 0 ? 'An AI I set up answers here, from what I have built and run for clients. Questions are saved so I can read them.' : `${ASK_MAX_USER_TURNS - turns} more ${ASK_MAX_USER_TURNS - turns === 1 ? 'question' : 'questions'} here, then it is better on a call.`}</p>
        </form>
      )}
      {error && <p className="ask-error" role="alert">{error} You can still <a href="/book?source=ask">book a call</a> and ask me directly.</p>}
      {full && <p className="ask-full" ref={fullRef} tabIndex={-1}>That is as far as this box goes. The rest is quicker on a call. <TalkLink /></p>}
    </div>
  )
}
