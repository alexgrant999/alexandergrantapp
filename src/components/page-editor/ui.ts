'use client'

import { create } from 'zustand'
import type { FieldPath } from '@/components/landing/types'

/** One drag in progress: what is moving, and where the drop line sits in canvas coordinates. */
export type DragState = {
  label: string
  pointer: { x: number; y: number }
  line: { top: number; left: number; width: number } | null
}

export type MenuState =
  | { kind: 'block'; key: string }
  | { kind: 'item'; path: FieldPath }
  | { kind: 'add'; gap: number; anchor: string }
  | null

/** Pointer and focus state for the tools drawn over the page. Kept apart from the document store so hovering never redraws the page. */
type UiState = {
  hoverBlock: string | null
  hoverItem: FieldPath | null
  hoverShot: FieldPath | null
  focusBlock: string | null
  focusItem: FieldPath | null
  /** The link whose address bar is open, by the link's own path ('before.0.more', 'related.1', 'proofs.0.link'). */
  linkBar: FieldPath | null
  menu: MenuState
  drag: DragState | null
  /** A handle to focus once it is drawn, after a keyboard move or Escape out of a field. */
  focusHandle: { kind: 'block' | 'item' | 'shot'; key: string } | null
  /** The field holding focus, for its issue note. */
  focusField: FieldPath | null
  /** The picture slot a file is being dragged over. */
  dropShot: FieldPath | null
  /** The picture slot the library sheet will fill. */
  library: FieldPath | null
  /** Bumps when the page's layout may have moved, so the tools measure again. */
  tick: number
}

export const useUi = create<UiState>()(() => ({
  hoverBlock: null,
  hoverItem: null,
  hoverShot: null,
  focusBlock: null,
  focusItem: null,
  linkBar: null,
  menu: null,
  drag: null,
  focusHandle: null,
  focusField: null,
  dropShot: null,
  library: null,
  tick: 0,
}))

export function setUi(partial: Partial<UiState>) {
  const state = useUi.getState()
  for (const key of Object.keys(partial) as (keyof UiState)[]) {
    if (state[key] !== partial[key]) {
      useUi.setState(partial)
      return
    }
  }
}

export function bumpLayout() {
  useUi.setState(s => ({ tick: s.tick + 1 }))
}

export function closeMenu() {
  if (useUi.getState().menu) useUi.setState({ menu: null })
}
