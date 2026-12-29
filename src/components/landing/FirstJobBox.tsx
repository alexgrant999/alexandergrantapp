'use client'
import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { trackEvent, trackLead } from '@/lib/track'
import { ASK_MAX_CHARS, firstJobEnquiry, isFirstJobQuestion, type AskMessage } from '@/lib/validators/ask'
import { ENQUIRY_MAX_CHARS } from '@/lib/validators/enquiry'

const MAX_TURNS = 2
/** Sent by a JobLink further down the page. The detail is the visitor's first message. */
const JOB_EVENT = 'first-job:start'
const ASK_FALLBACK = 'That did not go through.'
const SEND_FALLBACK = 'That did not go through. Try again, or email me at alexandergrantapp@gmail.com.'

const EXAMPLES = [
  { label: 'Missed calls after hours', text: 'People call after we close and nobody picks up. By morning some of them have gone somewhere else.' },
  { label: 'Chasing quotes', text: 'I send quotes out and then never find the time to follow them up.' },
  { label: 'The same questions by email', text: 'I answer the same few questions by email every day: prices, hours, what to bring.' },
  { label: 'Reports done by hand', text: 'I put the monthly numbers together by hand from a few different places.' },
]

const SMALL = 'text-[1.0625rem] leading-normal'
const LABEL = 'block text-[1.1875rem] leading-[1.35] font-bold'
const LAMP_BUTTON =
  'inline-flex min-h-[52px] cursor-pointer items-center justify-center rounded-[2px] bg-(--lamp) px-6 text-[1.0625rem] leading-none font-bold whitespace-nowrap text-(--night) transition-colors duration-300 not-aria-disabled:hover:bg-(--lamp-core) ' +
  'aria-disabled:cursor-default aria-disabled:bg-(--line) aria-disabled:text-(--dim)'
const LINK = 'inline-block py-3 font-bold underline decoration-1 underline-offset-[5px] hover:decoration-2'

async function errorFrom(res: Response, fallback: string): Promise<string> {
  const body: unknown = await res.json().catch(() => null)
  return body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' && body.error.trim() ? body.error : fallback
}

/** One job in the page's list. Pressing it goes up to the box and starts a plan for that job. Without scripts it is still a link to the box. */
export function JobLink({ job }: { job: string }) {
  return (
    <a
      className="lp-job"
      href="#first-job"
      onClick={() => {
        trackEvent('job_tap', { job: job.slice(0, 80) })
        window.dispatchEvent(new CustomEvent(JOB_EVENT, { detail: `The job I want to hand over: ${job}` }))
      }}
    >
      <span>{job}</span>
      <span className="lp-job-go">Get a plan</span>
    </a>
  )
}

/**
 * "What eats your week?": the visitor says what takes their time, a plan for the first job to
 * hand to AI streams in underneath, and one email field sends both to Alex.
 */
export function FirstJobBox() {
  const id = useId()
  const [messages, setMessages] = useState<AskMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [emailWrong, setEmailWrong] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const abort = useRef<AbortController | null>(null)
  const tracked = useRef({ ask: false, reply: false })
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const trapRef = useRef<HTMLInputElement>(null)
  const fullRef = useRef<HTMLParagraphElement>(null)
  const sentRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => () => abort.current?.abort(), [])

  const asked = messages.filter(m => m.role === 'user').map(m => m.content)
  const last = messages.at(-1)
  const reply = !busy && last?.role === 'assistant' ? last.content.trim() : ''
  const plan = messages.filter(m => m.role === 'assistant' && !isFirstJobQuestion(m.content)).map(m => m.content.trim()).join('\n\n')
  const full = asked.length >= MAX_TURNS && !busy
  // A thin message gets a question back rather than a plan, so the field to answer it comes before the email step.
  const asksBack = isFirstJobQuestion(reply) && !full
  // Read out once, in full. A live region would read the arriving text in fragments.
  const announcement = busy ? 'Writing back.' : !error && reply ? `Reply: ${reply}` : ''

  // The field unmounts after the last turn, which drops focus to the page. Keep the reader's place.
  useEffect(() => {
    if (full && document.activeElement === document.body) fullRef.current?.focus()
  }, [full])

  useEffect(() => {
    if (sentTo) sentRef.current?.focus()
  }, [sentTo])

  // A job picked from the list starts over, whatever is in the box, so its plan is never a second turn on another job.
  const startJob = useEffectEvent((text: string) => {
    if (sending) return
    abort.current?.abort()
    setSentTo('')
    setSendError('')
    void ask(text, [])
  })

  useEffect(() => {
    const onJob = (e: Event) => startJob((e as CustomEvent<string>).detail)
    window.addEventListener(JOB_EVENT, onJob)
    return () => window.removeEventListener(JOB_EVENT, onJob)
  }, [])

  function askDraft() {
    const text = draft.trim()
    if (!text || busy || sending || asked.length >= MAX_TURNS) return
    void ask(text, messages)
  }

  async function ask(text: string, before: AskMessage[]) {
    if (!tracked.current.ask) {
      tracked.current.ask = true
      trackEvent('first_job_ask')
    }

    const history: AskMessage[] = [...before, { role: 'user', content: text }]
    setMessages([...history, { role: 'assistant', content: '' }])
    setDraft('')
    setError('')
    setBusy(true)

    const controller = new AbortController()
    abort.current = controller
    let written = ''
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, topic: 'first-job' }),
        signal: controller.signal,
      })
      if (!res.ok || !res.body) throw new Error(await errorFrom(res, ASK_FALLBACK))
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        written += decoder.decode(value, { stream: true })
        setMessages([...history, { role: 'assistant', content: written }])
      }
      if (!written.trim()) throw new Error(ASK_FALLBACK)
      if (!isFirstJobQuestion(written) && !tracked.current.reply) {
        tracked.current.reply = true
        trackEvent('first_job_reply')
      }
    } catch (e) {
      if (controller.signal.aborted) return
      // A reply that broke off part way stays on the page. One that never started hands the visitor their words back.
      if (!written.trim()) {
        setMessages(before)
        setDraft(text)
      }
      setError(e instanceof Error && e.message && e.name !== 'TypeError' ? e.message : ASK_FALLBACK)
    } finally {
      // A plan started over from the list owns the box now.
      if (abort.current === controller) setBusy(false)
    }
  }

  function onAsk(e: FormEvent) {
    e.preventDefault()
    askDraft()
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    askDraft()
  }

  async function onSend(e: FormEvent) {
    e.preventDefault()
    if (sending) return
    const address = email.trim()
    if (!address.includes('@')) {
      setSendError(address ? 'That email doesn’t look right yet. Check it and try again.' : 'Type your email so I can reply.')
      setEmailWrong(true)
      emailRef.current?.focus()
      return
    }
    setSending(true)
    setSendError('')
    setEmailWrong(false)
    try {
      const res = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, question: firstJobEnquiry(asked, plan, ENQUIRY_MAX_CHARS), source: 'first-job', company: trapRef.current?.value ?? '' }),
      })
      if (res.ok) {
        if (!trapRef.current?.value) trackLead('first_job')
        setSentTo(address)
        return
      }
      setSendError(await errorFrom(res, SEND_FALLBACK))
      if (res.status === 400) setEmailWrong(true)
    } catch {
      setSendError(SEND_FALLBACK)
    } finally {
      setSending(false)
    }
  }

  const sendForm = (
    <form onSubmit={onSend} noValidate aria-label="Send this to Alex" className="mt-7">
      <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Website</label>
        <input ref={trapRef} id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <label htmlFor={`${id}-email`} className={LABEL}>Your email</label>
      <div className="mt-1 flex flex-col gap-4 sm:flex-row sm:items-end">
        <input
          ref={emailRef}
          id={`${id}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
          required
          value={email}
          onChange={e => setEmail(e.target.value)}
          aria-invalid={emailWrong || undefined}
          aria-describedby={`${id}-send-note${emailWrong ? ` ${id}-send-status` : ''}`}
          className="block min-h-[52px] w-full min-w-0 flex-1 rounded-none border-b border-(--dim) bg-transparent text-[1.125rem] leading-normal aria-invalid:border-b-[3px] aria-invalid:border-double aria-invalid:border-(--cream)"
        />
        <button type="submit" className={LAMP_BUTTON} aria-disabled={sending || undefined}>{sending ? 'Sending…' : 'Send this to Alex'}</button>
      </div>
      <p id={`${id}-send-status`} role="status" className={`${sendError ? 'mt-3' : ''} ${SMALL} font-bold`}>{sendError}</p>
      <p id={`${id}-send-note`} className={`mt-3 ${SMALL} text-(--dim)`}>I get what you wrote, and as much of the plan as fits. I read these myself and reply by email.</p>
      <p className={SMALL}><a href="#book" className={LINK}>Or book a call</a></p>
    </form>
  )

  return (
    <div className="grid grid-cols-1 gap-x-[clamp(40px,7vw,120px)] gap-y-7 min-[861px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div>
        <h2 className="font-(family-name:--display) text-[clamp(2.25rem,4.4vw,4.25rem)] leading-[1.02] font-medium tracking-[-.005em] text-balance">What eats your week?</h2>
        <p className="mt-4 max-w-[38ch] text-[1.125rem] leading-[1.55] text-pretty">An AI I set up writes back with the first job to hand over, and how. Questions are saved so I can read them.</p>
      </div>

      <div className="min-w-0 max-w-[640px]" data-clarity-mask="true">
        {messages.map((m, n) => m.role === 'user'
          ? <p key={n} className={`${SMALL} text-(--dim) wrap-anywhere whitespace-pre-wrap`}><span className="sr-only">You wrote: </span>{m.content}</p>
          : <p key={n} className="mt-2 mb-5 border-b border-(--line) pb-5 text-[1.125rem] leading-[1.62] wrap-anywhere whitespace-pre-wrap"><span className="sr-only">Reply: </span>{m.content || <span className="text-(--dim)">Writing back</span>}</p>)}
        <p className="sr-only" aria-live="polite">{announcement}</p>

        {error && <p role="alert" className="mb-5 font-bold">{error} You can still <a href="#book" className={LINK}>book a call</a> and ask me directly.</p>}
        {full && !sentTo && <p ref={fullRef} tabIndex={-1} className="font-bold">That is as far as this box goes. Send it to me below, or book a call.</p>}

        {reply && !asksBack && !sentTo && sendForm}

        {!full && !sentTo && (
          <form onSubmit={onAsk} className={reply && !asksBack ? 'mt-7' : ''}>
            <label htmlFor={`${id}-input`} className={LABEL}>{asked.length === 0 ? 'What do you do, and what takes up the time?' : asksBack ? 'Write back' : 'Ask one thing about it'}</label>
            <div className={`mt-3 flex flex-col gap-2 rounded-[3px] border bg-(--field) p-1.5 has-[textarea:focus-visible]:border-(--lamp-core) has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-(--lamp) sm:flex-row sm:items-end ${asked.length === 0 || asksBack ? 'border-(--lamp) shadow-[0_0_22px_-2px_oklch(75%_.15_62/.42),0_0_80px_-6px_oklch(75%_.15_62/.3)]' : 'border-(--dim)'}`}>
              <textarea
                ref={inputRef}
                id={`${id}-input`}
                rows={asked.length === 0 ? 3 : 1}
                maxLength={ASK_MAX_CHARS}
                placeholder={asked.length === 0 ? 'I run a small plumbing company. My evenings go on calling people back and chasing quotes.' : ''}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={onKeyDown}
                className="field-sizing-content max-h-[9.5em] min-h-[52px] w-full min-w-0 flex-1 resize-none bg-transparent px-3 py-3 text-[1.125rem] leading-normal caret-(--lamp) outline-none! placeholder:text-(--faint) placeholder:opacity-100"
              />
              <button type="submit" className={LAMP_BUTTON} aria-disabled={busy || sending || !draft.trim() || undefined}>{busy ? 'Writing back' : asked.length === 0 ? 'Write my plan' : asksBack ? 'Send answer' : 'Ask'}</button>
            </div>
          </form>
        )}

        {asked.length === 0 && (
          <div role="group" aria-labelledby={`${id}-examples`} className="mt-5">
            <p id={`${id}-examples`} className={`${SMALL} text-(--dim)`}>Or start from one of these</p>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {EXAMPLES.map(({ label, text }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setDraft(text)
                    inputRef.current?.focus()
                  }}
                  className="min-h-11 cursor-pointer rounded-[2px] border border-(--cream)/55 px-4 py-2 text-left text-[1.0625rem] leading-snug transition-colors duration-300 hover:border-(--cream)"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {asksBack && !sentTo && sendForm}
        {sentTo && (
          <>
            <p ref={sentRef} tabIndex={-1} className="font-bold wrap-anywhere">Sent to Alex. I’ll reply to {sentTo}.</p>
            <p className={SMALL}><a href="#book" className={LINK}>Or book a call</a></p>
          </>
        )}
      </div>
    </div>
  )
}
