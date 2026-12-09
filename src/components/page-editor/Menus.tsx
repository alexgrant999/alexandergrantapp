'use client'

import { useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Copy, ImagePlus, Link2, ListPlus, Plus, Quote, Shapes, Trash2, X } from 'lucide-react'
import { ADVENTURELINE, BACK_OFFICE, BALI_SPIRIT, PLAYDAY, TEDDY, TRNZK } from '@/components/landing/proofs'
import type { Proof } from '@/components/landing/types'
import {
  addProof, addProofPart, addRow, addSection, addSectionPart, blockLabel, changeKind, deleteBlock, deleteRow, duplicateBlock, moveBlockBy, moveRowBy,
  removeProofPart, removeSectionPart, rowName,
} from './commands'
import { useModKey } from './chrome'
import { describePath } from './labels'
import { bodyRun, getAt, parseBlockKey, runIndexOf, sectionAt, sectionKind, SECTION_KINDS, splitItemPath, type SectionKind } from './ops'
import { Menu, MenuHeading, MenuItem, MenuSeparator } from './Menu'
import { useEditor } from './store'
import { setUi } from './ui'

const PROOF_SET: Proof[] = [PLAYDAY, TRNZK, ADVENTURELINE, BALI_SPIRIT, BACK_OFFICE, TEDDY]

function closeAndFocus(id: string, returnFocus: boolean) {
  setUi({ menu: null })
  if (returnFocus) document.getElementById(id)?.focus()
}

type BlockView = 'main' | 'above' | 'below' | 'type' | 'proof'

export function BlockMenu({ blockKey, triggerId, style }: { blockKey: string; triggerId: string; style: CSSProperties }) {
  const [view, setView] = useState<BlockView>('main')
  const doc = useEditor(s => s.doc)
  const mod = useModKey()
  const ref = parseBlockKey(blockKey)
  if (!ref) return null
  const at = runIndexOf(doc, ref)
  const total = bodyRun(doc).length
  const section = sectionAt(doc, ref)
  const kind = section ? sectionKind(section) : null
  const done = () => setUi({ menu: null })
  const onClose = (returnFocus: boolean) => closeAndFocus(triggerId, returnFocus)
  const back = <MenuItem icon={<ArrowLeft size={18} />} onSelect={() => setView('main')}>Back</MenuItem>

  if (view === 'above' || view === 'below') {
    const gap = view === 'above' ? at : at + 1
    return (
      <Menu label={view === 'above' ? 'Add a section above' : 'Add a section below'} view={view} onClose={onClose} style={style}>
        {back}
        <MenuSeparator />
        <MenuHeading>{view === 'above' ? 'New section above, as' : 'New section below, as'}</MenuHeading>
        {SECTION_KINDS.map(k => (
          <MenuItem key={k.kind} icon={<Plus size={18} />} onSelect={() => { done(); addSection(gap, k.kind) }}>{k.label}</MenuItem>
        ))}
      </Menu>
    )
  }

  if (view === 'type' && kind) {
    return (
      <Menu label="Change the section type" view={view} onClose={onClose} style={style}>
        {back}
        <MenuSeparator />
        <MenuHeading>Show this section as</MenuHeading>
        {SECTION_KINDS.map(k => (
          <MenuItem key={k.kind} checked={k.kind === kind} onSelect={() => { done(); changeKind(blockKey, k.kind) }}>{k.label}</MenuItem>
        ))}
        <p className="m-0 px-3 pt-1 pb-2 text-[14px] text-(--pe-text-2)">Nothing you wrote is lost. Rows carry across.</p>
      </Menu>
    )
  }

  if (view === 'proof') {
    const names = new Set(doc.proofs.map(p => p.name))
    return (
      <Menu label="Add a client story" view={view} onClose={onClose} style={style} className="w-80">
        {back}
        <MenuSeparator />
        <MenuHeading>Add a client story</MenuHeading>
        {PROOF_SET.map(proof => (
          <MenuItem key={proof.name} icon={<Plus size={18} />} disabled={names.has(proof.name)} hint={names.has(proof.name) ? 'On the page' : proof.sign[0]} onSelect={() => { done(); addProof(proof) }}>
            {proof.name}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem icon={<Plus size={18} />} onSelect={() => { done(); addProof(null) }}>A blank story</MenuItem>
      </Menu>
    )
  }

  return (
    <Menu label={`${blockLabel(doc, ref)} options`} view={view} onClose={onClose} style={style}>
      <MenuHeading>{blockLabel(doc, ref)}</MenuHeading>
      <MenuItem icon={<ArrowUp size={18} />} disabled={at === 0} hint={`Alt ↑`} onSelect={() => moveBlockBy(blockKey, -1, 'menu')}>Move up</MenuItem>
      <MenuItem icon={<ArrowDown size={18} />} disabled={at === total - 1} hint={`Alt ↓`} onSelect={() => moveBlockBy(blockKey, 1, 'menu')}>Move down</MenuItem>
      <MenuSeparator />
      <MenuItem icon={<Plus size={18} />} onSelect={() => setView('above')}>Add a section above</MenuItem>
      <MenuItem icon={<Plus size={18} />} onSelect={() => setView('below')}>Add a section below</MenuItem>
      {ref.kind === 'proofs' ? <MenuItem icon={<ListPlus size={18} />} onSelect={() => setView('proof')}>Add a client story</MenuItem> : null}
      {section && kind ? (
        <>
          <MenuItem icon={<Copy size={18} />} onSelect={() => { done(); duplicateBlock(blockKey) }}>Duplicate</MenuItem>
          <MenuItem icon={<Shapes size={18} />} hint={SECTION_KINDS.find(k => k.kind === kind)?.label} onSelect={() => setView('type')}>Change type</MenuItem>
          <MenuSeparator />
          {kind !== 'faq' && !section.body?.length ? (
            <MenuItem icon={<Plus size={18} />} onSelect={() => { done(); addSectionPart(blockKey, 'intro') }}>{kind === 'text' ? 'Add a paragraph' : 'Add an opening paragraph'}</MenuItem>
          ) : null}
          {kind === 'text' ? <MenuItem icon={<Plus size={18} />} onSelect={() => { done(); addSectionPart(blockKey, 'bullets') }}>Add bullets under the text</MenuItem> : null}
          {section.more ? (
            <MenuItem icon={<X size={18} />} onSelect={() => { done(); removeSectionPart(blockKey, 'more') }}>Remove the link at the end</MenuItem>
          ) : kind !== 'faq' ? (
            <MenuItem icon={<Link2 size={18} />} onSelect={() => { done(); addSectionPart(blockKey, 'more') }}>Add a link at the end</MenuItem>
          ) : null}
          {section.image ? (
            <MenuItem icon={<X size={18} />} onSelect={() => { done(); removeSectionPart(blockKey, 'image') }}>Remove the picture</MenuItem>
          ) : (
            <MenuItem icon={<ImagePlus size={18} />} onSelect={() => { done(); addSectionPart(blockKey, 'image') }}>Add a picture</MenuItem>
          )}
          <MenuSeparator />
          <MenuItem icon={<Trash2 size={18} />} danger hint={`${mod} Z undoes`} onSelect={() => deleteBlock(blockKey)}>Delete section</MenuItem>
        </>
      ) : null}
    </Menu>
  )
}

export function ItemMenu({ path, triggerId, style }: { path: string; triggerId: string; style: CSSProperties }) {
  const doc = useEditor(s => s.doc)
  const mod = useModKey()
  const item = splitItemPath(path)
  if (!item) return null
  const list = getAt(doc, item.list)
  const length = Array.isArray(list) ? list.length : 0
  const done = () => setUi({ menu: null })
  const proof = item.list === 'proofs' ? doc.proofs[item.index] : null
  const name = rowName(path)

  return (
    <Menu label={`${describePath(doc, path)} options`} onClose={returnFocus => closeAndFocus(triggerId, returnFocus)} style={style}>
      <MenuHeading>{describePath(doc, path)}</MenuHeading>
      <MenuItem icon={<ArrowUp size={18} />} disabled={item.index === 0} hint="Alt ↑" onSelect={() => moveRowBy(path, -1, 'menu')}>Move up</MenuItem>
      <MenuItem icon={<ArrowDown size={18} />} disabled={item.index >= length - 1} hint="Alt ↓" onSelect={() => moveRowBy(path, 1, 'menu')}>Move down</MenuItem>
      <MenuItem icon={<Plus size={18} />} hint={`${mod} ↵`} onSelect={() => { done(); addRow(item.list, item.index + 1) }}>
        {`Add a ${name.toLowerCase()} below`}
      </MenuItem>
      {proof ? (
        <>
          <MenuSeparator />
          {proof.quote ? (
            <MenuItem icon={<X size={18} />} onSelect={() => { done(); removeProofPart(item.index, 'quote') }}>Remove the quote</MenuItem>
          ) : (
            <MenuItem icon={<Quote size={18} />} onSelect={() => { done(); addProofPart(item.index, 'quote') }}>Add the client’s words</MenuItem>
          )}
          {proof.link ? (
            <MenuItem icon={<X size={18} />} onSelect={() => { done(); removeProofPart(item.index, 'link') }}>Remove the site link</MenuItem>
          ) : (
            <MenuItem icon={<Link2 size={18} />} onSelect={() => { done(); addProofPart(item.index, 'link') }}>Add a site link</MenuItem>
          )}
          {proof.shot ? (
            <MenuItem icon={<X size={18} />} onSelect={() => { done(); removeProofPart(item.index, 'shot') }}>Remove the screenshot</MenuItem>
          ) : (
            <MenuItem icon={<ImagePlus size={18} />} onSelect={() => { done(); addProofPart(item.index, 'shot') }}>Add a screenshot</MenuItem>
          )}
        </>
      ) : null}
      <MenuSeparator />
      <MenuItem icon={<Trash2 size={18} />} danger hint={`${mod} Z undoes`} onSelect={() => deleteRow(path)}>
        {`Delete ${name.toLowerCase()}`}
      </MenuItem>
    </Menu>
  )
}

export function AddMenu({ gap, triggerId, style }: { gap: number; triggerId: string; style: CSSProperties }) {
  return (
    <Menu label="Add a section here" onClose={returnFocus => closeAndFocus(triggerId, returnFocus)} style={style} className="w-64">
      <MenuHeading>New section here, as</MenuHeading>
      {SECTION_KINDS.map((k: { kind: SectionKind; label: string }) => (
        <MenuItem key={k.kind} icon={<Plus size={18} />} onSelect={() => { setUi({ menu: null }); addSection(gap, k.kind) }}>{k.label}</MenuItem>
      ))}
    </Menu>
  )
}
