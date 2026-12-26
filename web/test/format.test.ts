import { expect, test } from 'vitest'
import { duration, gist, limitView, namesOf, shortTarget } from '../src/lib/format'
import { TEXT } from '../src/lib/i18n'

const S = 1000, M = 60 * S, H = 60 * M

test.each([
  [5 * S, '5 วิ', '5s'],
  [4 * M + 12 * S, '4 นาที', '4 min'],
  [72 * M, '1 ชม. 12 นาที', '1h 12m'],
  [51 * H, '2 วัน 3 ชม.', '2d 3h'],
  [-3 * S, '0 วิ', '0s'],
])('%i ms reads %s and %s', (ms, th, en) => {
  expect(duration(ms, 'th')).toBe(th)
  expect(duration(ms, 'en')).toBe(en)
})

test('a limit shows its percent and the time to its reset', () => {
  expect(limitView({ kind: 'five_hour', percentUsed: 62.4, resetsAt: '2026-01-01T02:00:00Z' }, Date.parse('2026-01-01T00:30:00Z')))
    .toEqual({ percent: 62, resetIn: 90 * M })
})

test('after the reset the old percent is not shown as if it were current', () => {
  expect(limitView({ kind: 'five_hour', percentUsed: 62, resetsAt: '2026-01-01T02:00:00Z' }, Date.parse('2026-01-01T02:00:01Z')))
    .toEqual({ percent: null, resetIn: null })
})

test('a limit without a reset time still shows its percent', () => {
  expect(limitView({ kind: 'x', percentUsed: 8 }, 0)).toEqual({ percent: 8, resetIn: null })
})

test.each([
  ['src/SearchPage.tsx', 'src/SearchPage.tsx'],
  ['packages/server/src/configuration/environment/loadPaymentConfiguration.ts', '…/loadPaymentConfiguration.ts'],
  ['npm test -- --run --reporter verbose packages/server', 'npm test -- --run --reporter verbose packages/server'],
])('%s is shown as %s', (target, shown) => expect(shortTarget(target)).toBe(shown))

/** Every text, with functions called on sample values. */
const flat = (o: object, path = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => typeof v === 'object' ? flat(v, `${path}${k}.`) : [[path + k, typeof v === 'function' ? v('A', 'B') : v] as [string, string]])

test('both languages have the same texts, and English has no Thai left', () => {
  expect(flat(TEXT.en).map(([k]) => k)).toEqual(flat(TEXT.th).map(([k]) => k))
  expect(flat(TEXT.en).filter(([, v]) => /[\u0E00-\u0E7F]/.test(v))).toEqual([])
  expect(flat(TEXT.th).filter(([, v]) => !v)).toEqual([])
})

test('the gist of a long answer is one short line without its marks', () => {
  expect(gist('## Done\n\n**Two** files, see `a.ts`:\n\n- [one](https://x.y/z)\n- two * 3\n\n| a | b |\n| --- | :-: |\n| 1 | 2 |')).toBe('Done Two files, see a.ts: one two * 3 a b 1 2')
  expect(gist('```ts\nconst snake_case = 1\n```')).toBe('const snake_case = 1')
  expect(gist('เสร็จแล้ว')).toBe('เสร็จแล้ว')
  expect(gist('x '.repeat(4000)).length).toBeLessThanOrEqual(400)
})

test('files with the same name get as much of their folder as tells them apart', () => {
  expect([...namesOf(['README.md', 'plugin/starminal/README.md', 'plugin/usage/README.md', 'web/src/a.ts']).values()])
    .toEqual(['README.md', 'starminal/README.md', 'usage/README.md', 'a.ts'])
  expect([...namesOf(['web/src/index.ts', 'shared/src/index.ts', 'xindex.ts']).values()]).toEqual(['web/src/index.ts', 'shared/src/index.ts', 'xindex.ts'])
})
