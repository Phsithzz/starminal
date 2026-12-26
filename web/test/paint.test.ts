import { describe, expect, test } from 'vitest'
import type { Line } from '@starminal/shared'
import { paint } from '../src/lib/paint'

const lines = (...code: string[]): Line[] => code.map(l => ({ sign: l[0] as Line['sign'], text: l.slice(1) }))
/** What each colored word became, line by line. */
const tones = (path: string, ...code: string[]) =>
  paint(path, lines(...code)).map(line => Object.fromEntries(line.filter(b => b.tone).map(b => [b.text.trim(), b.tone])))

describe('code colors', () => {
  test('words have the colors that they have in the terminal', () => {
    expect(tones('src/a.ts', "+const map = await load('x', 30_000) // note")).toEqual([
      { const: 'make', await: 'word', load: 'name', "'x'": 'text', '30_000': 'value', '// note': 'note' },
    ])
    expect(tones('src/a.tsx', ' function Burst({ ok, lang }: { ok: boolean; lang: Lang; onGone(): void }) {')).toEqual([
      { function: 'make', Burst: 'name', '{ ok, lang }: { ok:': 'given', boolean: 'name', '; lang: Lang; onGone():': 'given', void: 'name', '}': 'given' },
    ])
  })

  test('a removed line stays plain, and does not disturb the lines around it', () => {
    expect(tones('a.ts', ' const a = `one', '-` + "', '+two`', ' const b = 1')).toEqual([
      { const: 'make', '`one': 'text' }, {}, { 'two`': 'text' }, { const: 'make', 1: 'value' },
    ])
  })

  test('no text is lost, whatever the file is', () => {
    const code = [' ', '+<a href="x">&amp; ก</a>', '-  if (x) {', '+\tif (y) {', ' ⋯', '+/* open']
    for (const path of ['a.tsx', 'a.vue', 'lib/main.dart', 'Dockerfile', 'run.ps1', 'notes.md', 'a.unknown', 'LICENSE', 'src\\b.py'])
      expect(paint(path, lines(...code)).map(line => line.map(b => b.text).join('')), path).toEqual(code.map(l => l.slice(1)))
  })

  test('an open comment ends where the shown part of the file ends', () => {
    expect(tones('a.ts', '+/* open', ' ⋯', '+const a = 1')[2]).toEqual({ const: 'make', 1: 'value' })
  })

  test('knows files by their name, and leaves unknown ones plain', () => {
    expect(tones('lib/main.dart', '+return 1')).toEqual([{ return: 'word', 1: 'value' }])
    expect(tones('Dockerfile', '+FROM node')).toEqual([{ FROM: 'word' }])
    expect(tones('a.vue', '+<b class="x">')[0]).toMatchObject({ '"x"': 'text' })
    expect(tones('a.unknown', '+const a = 1')).toEqual([{}])
  })
})
