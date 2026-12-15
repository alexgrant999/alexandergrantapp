'use client'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useState } from 'react'
import { FOCUS, LABEL } from './ui'

export type SortDir = 'asc' | 'desc'

export interface SortState<K extends string> {
  key: K
  dir: SortDir
}

/** What a column sorts on: the number or text under the cell, null when the cell is empty. */
export type SortValue = string | number | null

/** Empty cells go last in both directions. Text sorts without regard to case, with numbers inside it in number order. */
export function compareBy<T>(value: (row: T) => SortValue, dir: SortDir): (a: T, b: T) => number {
  return (a, b) => {
    const x = value(a)
    const y = value(b)
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true, sensitivity: 'base' })
    return dir === 'asc' ? order : -order
  }
}

/** A stable sort that leaves the rows it was given alone. */
export function sortRows<T, K extends string>(rows: T[], sort: SortState<K>, values: Record<K, (row: T) => SortValue>): T[] {
  return [...rows].sort(compareBy(values[sort.key], sort.dir))
}

/** Pressing the sorted column flips it. Pressing another starts it at firstDir: most first for figures, A to Z for text. */
export function useSort<K extends string>(initial: SortState<K>) {
  const [sort, setSort] = useState(initial)
  const toggle = (key: K, firstDir: SortDir) => setSort(now => (now.key === key ? { key, dir: now.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: firstDir }))
  return { sort, toggle }
}

/** A column heading that sorts its table. Figures are right aligned and start with the most first. */
export function SortHead<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  numeric = false,
  className = '',
}: {
  label: string
  sortKey: K
  sort: SortState<K>
  onSort: (key: K, firstDir: SortDir) => void
  numeric?: boolean
  className?: string
}) {
  const active = sort.key === sortKey
  const Arrow = sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined} className={`px-0 py-0 align-bottom ${numeric ? 'text-right' : 'text-left'} ${className}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey, numeric ? 'desc' : 'asc')}
        className={`relative inline-flex min-h-11 cursor-pointer items-end rounded-lg px-3 py-3 ${numeric ? 'text-right' : 'text-left'} ${LABEL} ${FOCUS} ${active ? 'text-[#e8e8f0]' : 'hover:text-[#e8e8f0]'}`}
      >
        {label}
        {/* The arrow sits in the right padding, so a heading is no wider sorted than unsorted and eleven of them fit. */}
        {active && <Arrow size={10} aria-hidden="true" className="absolute right-0.5 bottom-3.5" />}
        <span className="sr-only">{active ? `, sorted ${sort.dir === 'asc' ? 'lowest or A first' : 'highest or Z first'}, press to reverse` : ', press to sort'}</span>
      </button>
    </th>
  )
}
