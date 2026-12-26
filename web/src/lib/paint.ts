import { GAP, type Line } from '@starminal/shared'
import dart from 'highlight.js/lib/languages/dart'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import powershell from 'highlight.js/lib/languages/powershell'
import { common, createLowlight } from 'lowlight'

/** What a word is in the code. Each has its color in index.css, the same as in the terminal. */
export type Tone = 'word' | 'make' | 'name' | 'given' | 'text' | 'value' | 'note'
export type Bit = { text: string; tone?: Tone }
export type Paint = typeof paint

const reader = createLowlight({ ...common, dart, dockerfile, powershell })
reader.registerAlias({ xml: ['vue', 'svelte', 'astro'] })

const TONES: Record<string, Tone> = {
  keyword: 'word', operator: 'word', tag: 'word', name: 'word', 'selector-tag': 'word',
  title: 'name', built_in: 'name', type: 'name', attr: 'name', attribute: 'name', section: 'name', 'selector-class': 'name', 'selector-id': 'name',
  params: 'given', 'template-variable': 'given',
  string: 'text', regexp: 'text', link: 'text', code: 'text',
  number: 'value', literal: 'value', symbol: 'value', bullet: 'value',
  comment: 'note', quote: 'note', meta: 'note', doctag: 'note',
}
/** Words that make something new have their own color. */
const MAKERS = new Set(['const', 'let', 'var', 'function', 'class', 'interface', 'type', 'enum', 'def', 'fn', 'func', 'fun', 'struct', 'trait', 'impl', 'final', 'lambda'])

type Node = { type: string; value?: string; properties?: { className?: unknown }; children?: Node[] }

/** Splits the lines of an edit into colored words. A removed line stays plain, as in the terminal. */
export function paint(path: string, patch: Line[]): Bit[][] {
  const lines: Bit[][] = patch.map(l => [{ text: l.text }])
  const language = languageOf(path)
  if (!language) return lines
  let part: number[] = []
  const paintPart = () => {
    const code = part.map(i => patch[i]!.text).join('\n')
    splitLines(bitsOf(reader.highlight(language, code) as Node)).forEach((bits, i) => { lines[part[i]!] = bits })
    part = []
  }
  patch.forEach((l, i) => {
    if (l.sign === ' ' && l.text === GAP) paintPart()
    else if (l.sign !== '-') part.push(i)
  })
  paintPart()
  return lines
}

function languageOf(path: string): string | undefined {
  const ending = path.split(/[\\/]/).pop()!.split('.').pop()!.toLowerCase()
  return reader.registered(ending) ? ending : undefined
}

function bitsOf(node: Node, tone?: Tone): Bit[] {
  if (node.type === 'text') return [{ text: node.value!, ...(tone && { tone: tone === 'word' && MAKERS.has(node.value!) ? 'make' : tone }) }]
  const kind = (node.properties?.className as string[] | undefined)?.[0]?.replace('hljs-', '')
  // Code inside a text, such as ${name}, is plain again.
  const own = kind === undefined ? tone : kind === 'subst' ? undefined : TONES[kind] ?? tone
  return node.children!.flatMap(child => bitsOf(child, own))
}

function splitLines(bits: Bit[]): Bit[][] {
  const lines: Bit[][] = [[]]
  for (const bit of bits) bit.text.split('\n').forEach((text, i) => {
    if (i) lines.push([])
    if (text) lines.at(-1)!.push({ ...bit, text })
  })
  return lines
}
