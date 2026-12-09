'use client'

import type { PageFieldIssue } from '@/types/page-editor'
import { ui } from './chrome'
import { setField } from './ops'
import { commit, openPanel, useEditor } from './store'
import { Sheet } from './Sheet'

const SITE = 'alexandergrant.app'

type Counter = { max: number; aim: [number, number]; note: string }

const FIELDS: { path: 'crumb' | 'title' | 'description'; label: string; help: string; counter: Counter; multiline?: boolean }[] = [
  { path: 'title', label: 'Search title', help: 'The blue line in search results and the browser tab.', counter: { max: 120, aim: [30, 60], note: 'Search results show about 60 characters.' } },
  { path: 'description', label: 'Search description', help: 'The two lines under the title in search results.', counter: { max: 320, aim: [110, 155], note: 'Search results show about 155 characters.' }, multiline: true },
  { path: 'crumb', label: 'Page name', help: 'The short name at the top of the page and in the page list.', counter: { max: 80, aim: [1, 40], note: 'Keep it short.' } },
]

function count(value: string, counter: Counter): { text: string; warn: boolean } {
  const n = value.trim().length
  if (n === 0) return { text: 'Empty', warn: true }
  if (n > counter.aim[1]) return { text: `${n} characters. ${counter.note}`, warn: true }
  if (n < counter.aim[0]) return { text: `${n} characters. A little more would help.`, warn: false }
  return { text: `${n} characters`, warn: false }
}

function clip(text: string, max: number): string {
  const clean = text.trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

const NO_ISSUES: PageFieldIssue[] = []

export function SettingsPanel() {
  const doc = useEditor(s => s.doc)
  const issues = useEditor(s => (s.showIssues ? s.issues : NO_ISSUES))
  const editable = useEditor(s => s.view.kind === 'edit')

  return (
    <Sheet title="Page settings" onClose={() => openPanel(null)} returnFocusTo="pe-open-settings">
      <div className="grid gap-6">
        <div>
          <p className={ui.label}>Address</p>
          <p className="m-0 mt-1 text-[16px] break-all text-(--pe-text)">{SITE}{doc.path}</p>
          <p className={`${ui.hint} m-0 mt-1`}>The address stays as it is, so links to the page keep working.</p>
        </div>

        {FIELDS.map(field => {
          const value = doc[field.path]
          const tally = count(value, field.counter)
          const issue = issues.find(i => i.path === field.path)?.message
          const id = `pe-setting-${field.path}`
          const shared = {
            id,
            value,
            maxLength: field.counter.max,
            readOnly: !editable,
            'aria-invalid': issue ? true : undefined,
            'aria-describedby': `${id}-help ${id}-count${issue ? ` ${id}-issue` : ''}`,
            onChange: (event: { target: { value: string } }) => commit(c => setField(c, field.path, event.target.value.replace(/[\r\n]+/g, ' ')), { typing: field.path }),
          }
          return (
            <div key={field.path}>
              <label htmlFor={id} className={ui.label}>{field.label}</label>
              <p id={`${id}-help`} className={`${ui.hint} m-0 mt-0.5`}>{field.help}</p>
              {field.multiline ? <textarea {...shared} rows={4} className={`${ui.input} mt-2 resize-y leading-normal`} /> : <input {...shared} className={`${ui.input} mt-2`} />}
              <p id={`${id}-count`} aria-live="polite" className={`m-0 mt-1.5 text-[15px] ${tally.warn ? 'text-(--pe-warn)' : 'text-(--pe-text-2)'}`}>{tally.text}</p>
              {issue ? <p id={`${id}-issue`} className="m-0 mt-1 text-[15px] font-bold text-(--pe-warn)">{issue}</p> : null}
            </div>
          )
        })}

        <div>
          <p className={ui.label}>In search results it may look like this</p>
          <div className="mt-2 rounded-[3px] border border-(--pe-edge) bg-(--pe-bar) p-4">
            <p className="m-0 truncate text-[14px] text-(--pe-text-2)">{SITE} › {doc.path.replace(/^\//, '')}</p>
            <p className="m-0 mt-1 text-[19px] leading-snug text-(--pe-pencil)">{clip(doc.title, 60) || 'No title yet'}</p>
            <p className="m-0 mt-1 text-[15px] leading-normal text-(--pe-text-2)">{clip(doc.description, 155) || 'No description yet'}</p>
          </div>
          <p className={`${ui.hint} m-0 mt-1.5`}>Search engines sometimes pick their own words. This is a guide.</p>
        </div>
      </div>
    </Sheet>
  )
}
