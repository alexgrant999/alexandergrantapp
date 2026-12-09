import type { FieldPath, LandingContent } from '@/components/landing/types'
import { getAt, runIndexOf } from './ops'

/** What goes in an empty field, said plainly. */
export function placeholderFor(path: FieldPath): string {
  if (path === 'h1') return 'The headline, in the words people search for'
  if (path === 'lead') return 'How it feels today, in a sentence or two'
  if (path === 'crumb') return 'Short page name'
  if (path === 'proofHeading') return 'Heading over the client stories'
  if (/\.heading$/.test(path)) return 'Section heading'
  if (/\.body\.\d+$/.test(path)) return 'Write a paragraph'
  if (/\.bullets\.\d+$/.test(path)) return 'One short line'
  if (/\.steps\.\d+\.0$/.test(path)) return 'Step title'
  if (/\.steps\.\d+\.1$/.test(path)) return 'What happens in this step'
  if (/\.faq\.\d+\.0$/.test(path)) return 'A question people ask'
  if (/\.faq\.\d+\.1$/.test(path)) return 'The answer'
  if (/\.more\.label$/.test(path) || /^related\.\d+\.label$/.test(path)) return 'Link text'
  if (/\.sign\.0$/.test(path)) return 'A figure or a word'
  if (/\.sign\.1$/.test(path)) return 'What it stands for'
  if (/^proofs\.\d+\.name$/.test(path)) return 'Client name'
  if (/^proofs\.\d+\.summary$/.test(path)) return 'Two sentences on what changed'
  if (/\.quote\.0$/.test(path)) return 'What the client said'
  if (/\.quote\.1$/.test(path)) return 'Who said it'
  if (/\.link\.site$/.test(path)) return 'Site name'
  return 'Type here'
}

function sectionName(content: LandingContent, list: 'before' | 'after', index: number): string {
  const heading = content[list][index]?.heading.trim()
  if (heading) return `“${heading.length > 48 ? `${heading.slice(0, 46)}…` : heading}”`
  return `Section ${runIndexOf(content, { kind: 'section', list, index }) + 1}`
}

function proofName(content: LandingContent, index: number): string {
  const name = content.proofs[index]?.name.trim()
  return name ? `“${name}”` : `Client story ${index + 1}`
}

const SECTION_PARTS: [RegExp, (n: number) => string][] = [
  [/^heading$/, () => 'heading'],
  [/^body\.(\d+)$/, n => `paragraph ${n}`],
  [/^bullets\.(\d+)$/, n => `bullet ${n}`],
  [/^steps\.(\d+)\.0$/, n => `step ${n} title`],
  [/^steps\.(\d+)\.1$/, n => `step ${n} text`],
  [/^steps\.(\d+)$/, n => `step ${n}`],
  [/^faq\.(\d+)\.0$/, n => `question ${n}`],
  [/^faq\.(\d+)\.1$/, n => `answer ${n}`],
  [/^faq\.(\d+)$/, n => `question ${n}`],
  [/^more\.label$/, () => 'link text'],
  [/^more\.href$/, () => 'link address'],
  [/^more$/, () => 'link'],
  [/^image\.image$/, () => 'picture'],
  [/^image\.alt$/, () => 'picture description'],
  [/^image$/, () => 'picture'],
]

const PROOF_PARTS: [RegExp, string][] = [
  [/^name$/, 'name'],
  [/^sign\.0$/, 'sign'],
  [/^sign\.1$/, 'sign label'],
  [/^summary$/, 'story'],
  [/^quote\.0$/, 'quote'],
  [/^quote\.1$/, 'quote credit'],
  [/^quote$/, 'quote'],
  [/^link\.url$/, 'site address'],
  [/^link\.site$/, 'site name'],
  [/^link$/, 'site link'],
  [/^shot\.image$/, 'screenshot'],
  [/^shot\.alt$/, 'screenshot description'],
  [/^shot$/, 'screenshot'],
]

/** A field's name in plain words, for labels and the list of things to fix before publishing. */
export function describePath(content: LandingContent, path: FieldPath): string {
  const top: Record<string, string> = { h1: 'Headline', lead: 'Lead', crumb: 'Page name', title: 'Search title', description: 'Search description', proofHeading: 'Client stories heading', path: 'Address', related: 'Related links', proofs: 'Client stories' }
  if (top[path]) return top[path]

  const section = /^(before|after)\.(\d+)(?:\.(.+))?$/.exec(path)
  if (section) {
    const name = sectionName(content, section[1] as 'before' | 'after', Number(section[2]))
    const rest = section[3]
    if (!rest) return `Section ${name}`
    for (const [pattern, label] of SECTION_PARTS) {
      const m = pattern.exec(rest)
      if (m) return `${name}, ${label(Number(m[1] ?? 0) + 1)}`
    }
    return `${name}, ${rest}`
  }

  const proof = /^proofs\.(\d+)(?:\.(.+))?$/.exec(path)
  if (proof) {
    const name = proofName(content, Number(proof[1]))
    if (!proof[2]) return `Client story ${name}`
    const part = PROOF_PARTS.find(([pattern]) => pattern.test(proof[2]))
    return `${name}, ${part ? part[1] : proof[2]}`
  }

  const related = /^related\.(\d+)(?:\.(label|href))?$/.exec(path)
  if (related) {
    const n = Number(related[1]) + 1
    if (related[2] === 'label') return `Related link ${n}, text`
    if (related[2] === 'href') return `Related link ${n}, address`
    return `Related link ${n}`
  }
  return path
}

/** True when the path points at something that still exists in the content. */
export function pathExists(content: LandingContent, path: FieldPath): boolean {
  return getAt(content, path) !== undefined
}
