import { expect, test, vi } from 'vitest'
import { createFinder } from '../src/goTo'
import { bringToFront } from '../src/window'

const entry = (sessionId: string, pid: unknown) => ({ sessionId, pid, cwd: '/x', status: 'busy' })

test('brings the program of exactly this session to the front, also when three have the same folder', async () => {
  const front = vi.fn(async () => 'front' as const), list = vi.fn(async () => [entry('a', 11), entry('b', 22), entry('c', 33)])
  const finder = createFinder(list, front)
  expect(await finder.goTo('b')).toBe('front')
  expect(await finder.goTo('c')).toBe('front')
  expect(front.mock.calls).toEqual([[22], [33]])
  // The first answer still counts, so the second click is faster.
  expect(list).toHaveBeenCalledTimes(1)
})

test('uses what the regular look at the list found, until that is old', async () => {
  let now = 0
  const front = vi.fn(async () => 'front' as const), list = vi.fn(async () => [entry('a', now ? 12 : 11)])
  const finder = createFinder(list, front, () => now)
  expect(await finder.list()).toEqual([entry('a', 11)])
  await finder.goTo('a')
  expect(list).toHaveBeenCalledTimes(1)
  now = 5 * 60_000
  await finder.goTo('a')
  expect(front.mock.calls).toEqual([[11], [12]])
})

test('a session that is not in the list, or an answer nobody can read, is lost', async () => {
  const front = vi.fn(async () => 'front' as const)
  for (const answer of [[], null, 'x', [entry('a', '1; calc')], [entry('a', -1)], [entry('a', undefined)], [null]]) expect(await createFinder(async () => answer, front).goTo('a')).toBe('lost')
  expect(await createFinder(async () => { throw new Error('no claude') }, front).goTo('a')).toBe('lost')
  expect(front).not.toHaveBeenCalled()
})

test.runIf(process.platform === 'win32')('Windows says so when the program is gone', async () => {
  expect(await bringToFront(4_000_000_000)).toBe('lost')
}, 20_000)
