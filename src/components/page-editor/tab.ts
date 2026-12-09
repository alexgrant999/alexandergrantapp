'use client'

/*
 * Which browser tab this editor is, and which tabs are still open.
 *
 * Unsaved copies and unanswered saves are kept in localStorage, which every tab of the site shares.
 * Each copy is tagged with the tab that wrote it, so a tab only ever treats its own as its own.
 * The id lives in sessionStorage, which a reload of the same tab keeps and other tabs do not see.
 * But a duplicated tab, or one opened with window.open, starts with a copy of that sessionStorage,
 * id and all. So the id is kept only when this load is a reload of the tab AND its Web Lock is free
 * this instant; anything else takes a new id. Waiting for the lock would let a copy inherit the id
 * the moment the original closes or reloads, and then call the original's save its own. The cost of
 * being strict is a new id when a reload finds the old page's lock not yet released: at worst one
 * needless conflict banner, never another tab's work written over.
 * The locks, held for the life of the page, also say which tabs are open, so a copy left by a
 * closed tab can be told from one still being typed in.
 */

const ID_KEY = 'page-editor:tab'
const LOCK_PREFIX = 'page-editor:tab:'

let claim: Promise<string | null> | null = null
let current: string | null = null

function mint(): string {
  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

/** Takes the lock for `id` if it is free right now and keeps it until the page goes away. Never waits. */
function hold(id: string): Promise<boolean> {
  return new Promise(resolve => {
    navigator.locks
      .request(`${LOCK_PREFIX}${id}`, { ifAvailable: true }, lock => {
        if (!lock) {
          resolve(false)
          return
        }
        resolve(true)
        return new Promise<never>(() => {})
      })
      .catch(() => resolve(false))
  })
}

/**
 * This tab's id, once it is safely this tab's alone. Null where the browser has no Web Locks: the
 * editor then keeps no copies between loads, rather than risk mistaking another tab's for its own.
 */
export function claimTab(): Promise<string | null> {
  if (claim) return claim
  claim = (async () => {
    if (typeof navigator === 'undefined' || !navigator.locks) return null
    let id: string | null = null
    try {
      id = window.sessionStorage.getItem(ID_KEY)
    } catch {
      return null
    }
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (id && navigation?.type === 'reload' && (await hold(id))) {
      current = id
      return id
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      id = mint()
      if (await hold(id)) {
        try {
          window.sessionStorage.setItem(ID_KEY, id)
        } catch {
          return null
        }
        current = id
        return id
      }
    }
    return null
  })()
  return claim
}

/** The claimed id, or null before the claim settles or without Web Locks. */
export function currentTab(): string | null {
  return current
}

/** The ids of every editor tab of this site that is open right now. */
export async function openTabs(): Promise<Set<string>> {
  const snapshot = await navigator.locks.query()
  const names = [...(snapshot.held ?? []), ...(snapshot.pending ?? [])].map(lock => lock.name ?? '')
  return new Set(names.filter(name => name.startsWith(LOCK_PREFIX)).map(name => name.slice(LOCK_PREFIX.length)))
}
