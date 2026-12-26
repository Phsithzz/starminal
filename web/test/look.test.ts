import { expect, test } from 'vitest'
import { lookOf } from '../src/lib/look'

const ids = Array.from({ length: 600 }, (_, i) => `12662ead-ee1c-459d-b47d-${i.toString(16).padStart(12, '0')}`)

test('the same session always gets the same world', () => {
  for (const id of ids.slice(0, 20)) expect(lookOf(id)).toEqual(lookOf(id))
})

test('ids that are almost the same still spread over all 18 worlds', () => {
  const uses = new Map<string, number>()
  for (const id of ids) { const l = lookOf(id); uses.set(l.kind + l.a, (uses.get(l.kind + l.a) ?? 0) + 1) }
  expect(uses.size).toBe(18)
  expect(Math.max(...uses.values())).toBeLessThan(75)
})
