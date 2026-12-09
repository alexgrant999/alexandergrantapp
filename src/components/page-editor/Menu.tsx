'use client'

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ui } from './chrome'

/**
 * A small menu laid over the page. Focus goes to the first item on open; arrows, Home and End move
 * through it; Escape closes it and gives focus back to whatever opened it. `view` changes when the
 * menu shows a second list (for example the section types), and focus goes to that list's first item.
 */
export function Menu({ label, view = 'main', onClose, children, style, className = 'w-72' }: {
  label: string
  view?: string
  onClose: (returnFocus: boolean) => void
  children: ReactNode
  style?: CSSProperties
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useLayoutEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])')?.focus()
    // Keep the whole menu on screen when it opens near the bottom of the window.
    const box = ref.current?.getBoundingClientRect()
    if (box && box.bottom > window.innerHeight) window.scrollBy(0, box.bottom - window.innerHeight + 16)
  }, [view])

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node
      if (ref.current?.contains(target)) return
      if (target instanceof Element && target.closest('[aria-haspopup="menu"][aria-expanded="true"]')) return
      close.current(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? [])
    const at = items.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => items[(i + items.length) % items.length]?.focus()
    if (event.key === 'ArrowDown') go(at + 1)
    else if (event.key === 'ArrowUp') go(at - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(items.length - 1)
    else if (event.key === 'Escape') close.current(true)
    else if (event.key === 'Tab') close.current(false)
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <div ref={ref} role="menu" aria-label={label} data-pe-chrome onKeyDown={onKeyDown} className={`${ui.panel} pointer-events-auto absolute z-20 p-1.5 ${className}`} style={style}>
      {children}
    </div>
  )
}

export function MenuItem({ icon, children, onSelect, disabled, danger, hint, checked }: {
  icon?: ReactNode
  children: ReactNode
  onSelect: () => void
  disabled?: boolean
  danger?: boolean
  hint?: string
  checked?: boolean
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      tabIndex={-1}
      className={cn(ui.menuItem, danger && 'text-(--pe-warn)')}
      onClick={() => {
        if (!disabled) onSelect()
      }}
    >
      <span className="flex w-5 shrink-0 justify-center" aria-hidden>
        {checked ? <Check size={18} /> : icon}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {hint ? <span className="shrink-0 text-[14px] text-(--pe-text-2)">{hint}</span> : null}
    </button>
  )
}

export function MenuHeading({ children }: { children: ReactNode }) {
  return <p className="m-0 truncate px-3 pt-2 pb-1.5 text-[14px] font-bold text-(--pe-text-2)">{children}</p>
}

export function MenuSeparator() {
  return <div role="separator" className="my-1.5 h-px bg-(--pe-edge)" />
}
