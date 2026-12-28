import { expect, test } from 'vitest'
import { createPasses } from '../src/passes'

test('a pass opens the door once', () => {
  const passes = createPasses(), pass = passes.make()
  expect(pass).toMatch(/^[\w-]{43}$/)
  expect(passes.use(pass)).toBe(true)
  expect(passes.use(pass)).toBe(false)
})

test('each is different, and one does not end the other', () => {
  const passes = createPasses(), [a, b] = [passes.make(), passes.make()]
  expect(a).not.toBe(b)
  expect([passes.use(b), passes.use(a)]).toEqual([true, true])
})

test('it is good for 5 minutes, long enough for a browser that asks who is there', () => {
  let now = 0
  const passes = createPasses(() => now), [early, late] = [passes.make(), passes.make()]
  now = 4 * 60_000
  expect(passes.use(early)).toBe(true)
  now = 5 * 60_000
  expect(passes.use(late)).toBe(false)
})

test('nothing else is a pass', () => {
  const passes = createPasses()
  for (const odd of [undefined, null, '', 5, {}, 'x'.repeat(43)]) expect(passes.use(odd)).toBe(false)
})
