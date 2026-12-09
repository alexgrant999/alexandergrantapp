'use client'

import { useSyncExternalStore, type CSSProperties } from 'react'

/*
 * The editor's own look, "blue pencil": the marks an editor makes on a proof in a blue that never
 * prints. The page underneath is warm and lit by lamplight; every tool laid over it is cool
 * graphite with pencil-blue marks, so nothing on screen can be mistaken for part of the page.
 * Graphite values are the dashboard's own; the blue is the paper kit's ledger rule (DESIGN.md).
 * Set once on the editor root and inherited by everything inside it.
 */
export const CHROME_VARS = {
  '--pe-font': "'Commissioner', 'Helvetica Neue', sans-serif",
  '--pe-bar': '#13131a',
  '--pe-panel': '#16161f',
  '--pe-raise': '#1e1e2e',
  '--pe-raise-2': '#252535',
  '--pe-text': '#e8e8f0',
  '--pe-text-2': '#c8c8d8',
  '--pe-pencil': 'oklch(80% .045 235)',
  '--pe-edge': 'oklch(80% .045 235 / .42)',
  '--pe-wash': 'oklch(80% .045 235 / .12)',
  '--pe-warn': '#e07a7a',
  '--pe-ink': '#13131a',
} as CSSProperties

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--pe-pencil)'

export const ui = {
  root: 'font-(family-name:--pe-font) text-[15px] leading-normal text-(--pe-text) antialiased',
  btn: `inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[3px] px-3 text-[15px] font-bold leading-tight text-(--pe-text) transition-colors duration-300 hover:bg-(--pe-raise) aria-disabled:cursor-not-allowed aria-disabled:text-(--pe-text-2) aria-disabled:opacity-60 aria-disabled:hover:bg-transparent motion-reduce:transition-none ${focus}`,
  iconBtn: `inline-flex size-11 shrink-0 items-center justify-center rounded-[3px] text-(--pe-text) transition-colors duration-300 hover:bg-(--pe-raise) aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:hover:bg-transparent aria-pressed:bg-(--pe-raise-2) aria-pressed:text-(--pe-pencil) motion-reduce:transition-none ${focus}`,
  primary: `inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[3px] bg-(--pe-pencil) px-4 text-[15px] font-bold leading-tight text-(--pe-ink) transition-[filter] duration-300 hover:brightness-110 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 motion-reduce:transition-none ${focus}`,
  outline: `inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[3px] border border-(--pe-edge) px-3 text-[15px] font-bold leading-tight text-(--pe-text) transition-colors duration-300 hover:border-(--pe-pencil) hover:bg-(--pe-raise) aria-disabled:cursor-not-allowed aria-disabled:opacity-60 motion-reduce:transition-none ${focus}`,
  danger: `inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[3px] border border-(--pe-warn) px-3 text-[15px] font-bold leading-tight text-(--pe-warn) transition-colors duration-300 hover:bg-(--pe-raise) motion-reduce:transition-none ${focus}`,
  panel: 'rounded-[3px] border border-(--pe-edge) bg-(--pe-panel) text-(--pe-text) shadow-[0_18px_44px_-14px_oklch(8%_.012_270/.85)]',
  input: 'block min-h-11 w-full rounded-[3px] border border-(--pe-edge) bg-(--pe-bar) px-3 py-2 text-[16px] text-(--pe-text) placeholder:text-(--pe-text-2) focus:border-(--pe-pencil) focus:outline-2 focus:outline-offset-0 focus:outline-(--pe-pencil) aria-invalid:border-(--pe-warn)',
  label: 'block text-[15px] font-bold text-(--pe-text)',
  hint: 'text-[15px] text-(--pe-text-2)',
  menuItem: `flex min-h-11 w-full items-center gap-3 rounded-[3px] px-3 text-left text-[15px] text-(--pe-text) hover:bg-(--pe-raise) focus-visible:bg-(--pe-raise) aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent ${focus}`,
  kbd: 'inline-flex min-w-7 items-center justify-center rounded-[3px] border border-(--pe-edge) bg-(--pe-bar) px-1.5 py-0.5 text-[14px] font-bold text-(--pe-text)',
}

function subscribeNothing() {
  return () => {}
}

/** "Cmd" on Apple keyboards, "Ctrl" elsewhere. */
export function useModKey(): 'Cmd' | 'Ctrl' {
  return useSyncExternalStore(
    subscribeNothing,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd' : 'Ctrl'),
    () => 'Cmd',
  )
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    callback => {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)')
      query.addEventListener('change', callback)
      return () => query.removeEventListener('change', callback)
    },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  )
}

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const DATE_TIME = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })
const TIME = new Intl.DateTimeFormat('en-US', { timeStyle: 'short' })

export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso))
}

export function formatTime(iso: string): string {
  return TIME.format(new Date(iso))
}
