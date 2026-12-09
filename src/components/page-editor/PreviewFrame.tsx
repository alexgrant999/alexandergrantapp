'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const SHELL = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"></body></html>'

/**
 * The page drawn inside an iframe, so its media queries and vw sizes answer to the frame's width
 * exactly as they would on a tablet or a phone. The page is rendered into the frame with a portal,
 * the site's style sheets are copied in, and links inside it go nowhere.
 */
export function PreviewFrame({ width, title, children }: { width: number | null; title: string; children: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [body, setBody] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const iframe = frame.current
    if (!iframe) return
    let cleanup = () => {}
    const ready = () => {
      const doc = iframe.contentDocument
      if (!doc) return
      for (const node of Array.from(document.head.querySelectorAll('link[rel="stylesheet"], style'))) doc.head.appendChild(node.cloneNode(true))
      const stop = (event: Event) => {
        const target = event.target as Element | null
        if (target?.closest?.('a') || event.type === 'submit') {
          event.preventDefault()
          event.stopPropagation()
        }
      }
      doc.addEventListener('click', stop, true)
      doc.addEventListener('submit', stop, true)
      cleanup = () => {
        doc.removeEventListener('click', stop, true)
        doc.removeEventListener('submit', stop, true)
      }
      setBody(doc.body)
    }
    // The frame starts on about:blank and then loads the shell; only the shell's body will stay.
    const doc = iframe.contentDocument
    if (doc?.URL === 'about:srcdoc' && doc.readyState === 'complete') ready()
    else iframe.addEventListener('load', ready, { once: true })
    return () => cleanup()
  }, [])

  return (
    <>
      <iframe ref={frame} title={title} srcDoc={SHELL} className="block h-full border-0 bg-(--pe-bar)" style={{ width: width === null ? '100%' : `${width}px` }} />
      {body ? createPortal(children, body) : null}
    </>
  )
}
