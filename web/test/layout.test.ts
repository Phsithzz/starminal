import { describe, expect, test } from 'vitest'
import type { Session, Status } from '@starminal/shared'
import { LAYOUTS } from '../src/lib/sessions'
import { arrange, filesAround, sizeOf, towerRow, type Item } from '../src/theme/multiverse/layout'

const STATUSES: Status[] = ['waiting', 'working', 'done', 'closed']
const items = (n: number, status?: Status): Item[] =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, status: status ?? STATUSES[i % 4]!, size: 1.3 + ((i * 7) % 6) * 0.2, order: i }))

/** Pairs of bubbles that cover each other when seen from the front. */
function overlaps(mode: (typeof LAYOUTS)[number], list: Item[], tall: boolean): string[] {
  const { spots } = arrange(mode, list, tall)
  const discs = list.map(i => { const s = spots.get(i.id)!; return { id: i.id, x: s.pos[0], y: s.pos[1], r: i.size * s.scale } })
  return discs.flatMap((a, i) => discs.slice(i + 1).filter(b => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r).map(b => `${a.id}-${b.id}`))
}

describe.each(LAYOUTS)('%s', mode => {
  test.each([[false], [true]])('1 to 14 bubbles never cover each other (tall screen: %s)', tall => {
    for (let n = 1; n <= 14; n++) {
      expect(overlaps(mode, items(n), tall), `${n} mixed`).toEqual([])
      expect(overlaps(mode, items(n, 'working'), tall), `${n} all working`).toEqual([])
    }
  })

  test('everything fits in the size it reports', () => {
    for (const tall of [false, true]) for (const n of [1, 6, 14]) {
      const list = items(n), { spots, center, width, height } = arrange(mode, list, tall)
      for (const i of list) {
        const { pos, scale } = spots.get(i.id)!, r = i.size * scale
        expect(Math.abs(pos[0] - center[0]) + r).toBeLessThanOrEqual(width / 2)
        expect(Math.abs(pos[1] - center[1]) + r).toBeLessThanOrEqual(height / 2)
      }
    }
  })

  test('the same sessions give the same places', () => expect(arrange(mode, items(7), false)).toEqual(arrange(mode, items(7), false)))

  test('no sessions is fine', () => {
    const { spots, width, height } = arrange(mode, [], false)
    expect(spots.size).toBe(0)
    expect(width > 0 && height > 0).toBe(true)
  })
})

test.each(['rings', 'tower'] as const)('%s puts sessions that need the user on top and finished ones at the bottom', mode => {
  const list = items(8).reverse(), { spots } = arrange(mode, list, false)
  const y = (s: Status) => list.filter(i => i.status === s).map(i => spots.get(i.id)!.pos[1])
  expect(Math.min(...y('waiting'))).toBeGreaterThan(Math.max(...y('working')))
  expect(Math.min(...y('working'))).toBeGreaterThan(Math.max(...y('done'), ...y('closed')))
})

/** Names keep their size in pixels, so on a small window they take more room between the bubbles. */
test.each([
  ['a low window', 880, 450, false],
  ['a large window', 1200, 780, false],
  ['a phone', 378, 470, true],
])('web: no name covers the planet of another bubble in %s', (_, wide, high, tall) => {
  // A phone shows the name alone, on one line.
  const name = tall ? { width: 104, height: 28 } : { width: 124, height: 46 }
  for (let n = 2; n <= 10; n++) {
    const list = items(n).map(i => ({ ...i, size: i.size * (tall ? 0.86 : 1) })), plan = arrange('web', list, tall)
    const unit = Math.max(plan.height / high, plan.width / wide)
    const at = (i: Item) => { const [x, y] = plan.spots.get(i.id)!.pos; return { x, y } }
    const covered = list.flatMap(a => list.filter(b => b !== a).filter(b => {
      const top = at(a), planet = at(b), nameTop = top.y - a.size * 1.04, nameBottom = nameTop - name.height * unit
      const dx = Math.max(0, Math.abs(planet.x - top.x) - (name.width * unit) / 2)
      const dy = Math.max(0, planet.y - nameTop, nameBottom - planet.y)
      return Math.hypot(dx, dy) < b.size * 0.44
    }).map(b => `${a.id} over ${b.id}`))
    expect.soft(covered, `${n} bubbles`).toEqual([])
  }
})

test.each([450, 600, 780])('tower: the row of each name is tall enough in a window %s px high', high => {
  for (let n = 1; n <= 14; n++) {
    const { row, oneLine } = towerRow(arrange('tower', items(n), false), n, high)
    expect(row, `${n} bubbles`).toBeGreaterThanOrEqual(oneLine ? 25 : 48)
  }
})

test('web leaves room for the core', () => {
  const { spots, coreAt } = arrange('web', items(9), false)
  for (const { pos } of spots.values()) expect(Math.hypot(pos[0] - coreAt[0], pos[1] - coreAt[1])).toBeGreaterThan(2.5)
})

test('a bubble grows with the lines changed, in steps, up to a limit', () => {
  const of = (added: number) => sizeOf({ added, removed: 0 } as Session)
  expect([0, 20, 21, 1e6].map(of)).toEqual([1.3, 1.5, 1.5, 2.3])
})

describe('files around a planet', () => {
  const names = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ path: `${to - i}.ts` }))
  const show = (places: Map<string, number>, files: { path: string }[], open: string | null = null) =>
    filesAround(places, files, open).map(f => `${f.path}@${places.get(f.path)}`)

  test('a new file takes the place of the one that it pushes out, the others stay', () => {
    const places = new Map<string, number>()
    expect(show(places, names(1, 5))).toEqual(['5.ts@4', '4.ts@3', '3.ts@2', '2.ts@1', '1.ts@0'])
    expect(show(places, names(1, 6))).toEqual(['6.ts@0', '5.ts@4', '4.ts@3', '3.ts@2', '2.ts@1'])
    for (let n = 7; n <= 20; n++) show(places, names(1, n))
    expect([...places.values()].sort()).toEqual([0, 1, 2, 3, 4])
  })

  test('an older file that is open is there too', () => {
    const places = new Map<string, number>()
    show(places, names(1, 5))
    expect(show(places, names(1, 9), '2.ts')).toContain('2.ts@1')
    expect(places.size).toBe(6)
    expect(show(places, names(1, 9))).toHaveLength(5)
  })
})
