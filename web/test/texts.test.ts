import { describe, expect, test } from 'vitest'
import { TEXT } from '../src/lib/i18n'
import en from '../src/lib/texts/en.json'
import th from '../src/lib/texts/th.json'

type Tree = { [key: string]: string | Tree }
const flat = (tree: Tree, at = ''): [string, string][] => Object.entries(tree).flatMap(([k, v]) => typeof v === 'string' ? [[at + k, v] as [string, string]] : flat(v, `${at}${k}.`))
const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()

/** The files come from Tolgee, where people can change them without seeing the code. */
describe('the texts from Tolgee', () => {
  const english = new Map(flat(en)), thai = new Map(flat(th))

  test('both languages have every text', () => {
    expect([...thai.keys()].sort()).toEqual([...english.keys()].sort())
  })

  test.each([...english.keys()])('%s has the same places to fill in, and no space at its ends that could get lost', key => {
    const [a, b] = [english.get(key)!, thai.get(key) ?? '']
    expect(holes(b)).toEqual(holes(a))
    for (const text of [a, b]) {
      expect(text).toBe(text.trim())
      expect(text).not.toBe('')
      // What is left after the places are filled in has no brackets, so none is misspelled.
      expect(text.replace(/\{\w+\}/g, '')).not.toMatch(/[{}]/)
    }
  })
})

test('values go into the texts', () => {
  expect(TEXT.en.file.nth(3, 12)).toBe('File 3/12')
  expect(TEXT.th.limit.resetIn('2 วัน')).toBe('รีเซ็ตในอีก 2 วัน')
  expect(TEXT.en.asks.permission('cp $& {time}')).toBe('Asks to use: cp $& {time}')
  expect(TEXT.en.asks.other('x')).toBe('Waits for your answer')
})
