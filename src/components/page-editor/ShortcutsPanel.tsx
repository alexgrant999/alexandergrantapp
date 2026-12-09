'use client'

import { ui, useModKey } from './chrome'
import { openPanel } from './store'
import { Sheet } from './Sheet'

export function ShortcutsPanel() {
  const mod = useModKey()
  const rows: [string[], string][] = [
    [[mod, 'Z'], 'Undo'],
    [[mod, 'Shift', 'Z'], 'Redo'],
    [[mod, 'S'], 'Save the draft now'],
    [[mod, 'B'], 'Bold, in text that allows it'],
    [[mod, 'I'], 'Italic'],
    [[mod, 'K'], 'Add or change a link'],
    [['Enter'], 'In a paragraph or bullet, start a new one'],
    [['Backspace'], 'At the start of a paragraph or bullet, join it to the one above'],
    [[mod, 'Enter'], 'Add a row below: a paragraph, bullet, step, question or story'],
    [['Alt', '↑'], 'Move the row or section you are in up'],
    [['Alt', '↓'], 'Move it down'],
    [['Alt', 'Shift', '↑'], 'Move the whole section, from inside a row'],
    [['Esc'], 'Step out of the text to its row or section handle'],
    [['Enter'], 'On a handle, open its options'],
    [[mod, 'V'], 'With a picture selected, paste an image into it'],
    [['?'], 'Show this list'],
  ]
  return (
    <Sheet title="Keyboard shortcuts" onClose={() => openPanel(null)} returnFocusTo="pe-open-shortcuts">
      <dl className="m-0 grid gap-0 divide-y divide-(--pe-edge)">
        {rows.map(([keys, what], i) => (
          <div key={i} className="flex items-start gap-4 py-2.5">
            <dt className="flex w-36 shrink-0 flex-wrap gap-1">
              {keys.map(key => <kbd key={key} className={ui.kbd}>{key}</kbd>)}
            </dt>
            <dd className="m-0 text-[15px] text-(--pe-text)">{what}</dd>
          </div>
        ))}
      </dl>
      <p className={`${ui.hint} m-0 mt-5`}>Every drag has a button too: open a handle for Move up, Move down, Add and Delete.</p>
    </Sheet>
  )
}
