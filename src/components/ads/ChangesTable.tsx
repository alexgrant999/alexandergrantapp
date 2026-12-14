import type { AdsChangeRow } from '@/types/ads'
import { when } from './format'
import { EmptyPanel, FIRST, MUTED, ROW, TD, TEXT, TH, TablePanel } from './ui'

export function ChangesTable({ changes }: { changes: AdsChangeRow[] }) {
  if (changes.length === 0) {
    return (
      <EmptyPanel title="No changes to show">
        Google has no record of anything being changed in this account lately. Changes made here or in Google Ads itself appear in this list.
      </EmptyPanel>
    )
  }

  const newestFirst = [...changes].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <>
      <TablePanel label="Changes made to this account, newest first. Times are New York.">
        <thead>
          <tr className="border-b border-[#1e1e2e]">
            <th scope="col" className={`${TH} ${FIRST} bg-[#16161f]`}>When (New York)</th>
            <th scope="col" className={TH}>Who</th>
            <th scope="col" className={TH}>What</th>
            <th scope="col" className={TH}>Where</th>
            <th scope="col" className={TH}>Detail</th>
          </tr>
        </thead>
        <tbody>
          {newestFirst.map((change, i) => (
            <tr key={`${i}:${change.at}:${change.what}`} className={ROW}>
              <th scope="row" className={`${TD} ${FIRST} whitespace-nowrap bg-[#16161f] text-left font-normal ${MUTED}`}>{when(change.at)}</th>
              <td className={`${TD} break-all ${change.who === 'Google' ? MUTED : TEXT}`}>{change.who}</td>
              <td className={`${TD} min-w-[9rem] font-medium ${TEXT}`}>{change.what}</td>
              <td className={`${TD} min-w-[12rem] ${TEXT}`}>{change.where}</td>
              <td className={`${TD} min-w-[14rem] max-w-[28rem] break-words ${MUTED}`}>{change.detail ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </TablePanel>
      <p className={`mt-3 max-w-prose text-sm ${MUTED}`}>
        {changes.length >= 100 ? 'These are the 100 most recent changes from the last 14 days. Older ones are in Google Ads itself.' : 'Changes from the last 14 days.'}
      </p>
    </>
  )
}
