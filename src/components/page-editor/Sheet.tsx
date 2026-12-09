'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { ui } from './chrome'

/**
 * A panel down the right side, over the page rather than beside it, so the page never reflows.
 * It does not block the page: Alex can keep editing with it open. Escape closes it and focus goes
 * back to the button that opened it.
 */
export function Sheet({ title, onClose, returnFocusTo, children, footer, width = 'w-[min(440px,100vw)]' }: {
  title: string
  onClose: () => void
  returnFocusTo?: string
  children: ReactNode
  footer?: ReactNode
  width?: string
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    heading.current?.focus()
    return () => {
      // Only when focus would otherwise be lost: a sheet closed by jumping to a field leaves focus in that field.
      const active = document.activeElement
      if (returnFocusTo && (!active || active === document.body)) document.getElementById(returnFocusTo)?.focus()
    }
  }, [returnFocusTo])

  return (
    <aside
      data-pe-chrome
      role="dialog"
      aria-modal="false"
      aria-label={title}
      className={`fixed top-14 right-0 bottom-0 z-[90] flex flex-col border-l border-(--pe-edge) bg-(--pe-panel) shadow-[-18px_0_44px_-20px_oklch(8%_.012_270/.9)] ${width}`}
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault()
          close.current()
        }
      }}
    >
      <div className="flex min-h-14 items-center justify-between gap-3 border-b border-(--pe-edge) pr-2 pl-5">
        <h2 ref={heading} tabIndex={-1} className="m-0 text-[18px] font-bold text-(--pe-text) outline-none">{title}</h2>
        <button type="button" className={ui.iconBtn} aria-label={`Close ${title.toLowerCase()}`} onClick={() => close.current()}>
          <X size={20} aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
      {footer ? <div className="border-t border-(--pe-edge) px-5 py-4">{footer}</div> : null}
    </aside>
  )
}
