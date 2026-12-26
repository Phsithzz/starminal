import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { EMPTY, reduce } from '@starminal/shared'
import type { ChangeBody, State } from '@starminal/shared'
import { compare, watchClaude } from '../src/claudeList'
import { createHub } from '../src/hub'

const MINUTE = 60_000
const play = (bodies: (ChangeBody & { app?: string })[], session = 'a'): State =>
  bodies.reduce((s, b, i) => reduce(s, { session, at: 1000 + i, name: 'shop', app: 'terminal', ...b } as never), EMPTY)
const entry = (status: string, more: object = {}) => ({ pid: 1, kind: 'interactive', sessionId: 'a', cwd: 'C:\\work\\shop', startedAt: 500, name: 'n', status, ...more })
const LATER = 1000 + 3 * MINUTE

describe('the list of open sessions', () => {
  test('adds sessions that were open before', () => {
    expect(compare(EMPTY, [entry('busy')], LATER)).toEqual([{ session: 'a', at: LATER, name: 'shop', type: 'seen', status: 'working', startedAt: 500 }])
    expect(compare(EMPTY, [entry('waiting'), entry('idle', { sessionId: 'b', cwd: '/home/me/blog/' })], LATER)).toMatchObject([{ status: 'waiting' }, { session: 'b', status: 'done', name: 'blog' }])
  })

  test('frees a session that is stuck, once it is silent for two minutes', () => {
    const stuck = play([{ type: 'prompt', text: 'x' }])
    expect(compare(stuck, [entry('idle')], LATER)).toMatchObject([{ session: 'a', type: 'seen', status: 'done' }])
    expect(compare(stuck, [entry('idle')], 1000 + MINUTE)).toEqual([])
    expect(compare(stuck, [entry('busy')], LATER)).toEqual([])
  })

  test('follows a session that sends nothing itself, without waiting', () => {
    const seen = play([{ type: 'seen', status: 'done' }])
    expect(compare(seen, [entry('busy')], 2000)).toMatchObject([{ type: 'seen', status: 'working' }])
  })

  test('closes a session that is gone', () => {
    const open = play([{ type: 'prompt', text: 'x' }])
    expect(compare(open, [], LATER)).toMatchObject([{ session: 'a', type: 'end' }])
    expect(compare(open, [], 1000 + MINUTE)).toEqual([])
    expect(compare(play([{ type: 'end' }]), [], LATER)).toEqual([])
  })

  test('closes a session without a window too, because the list shows those as well', () => {
    expect(compare(play([{ type: 'prompt', text: 'x', app: 'headless' }]), [], LATER)).toMatchObject([{ type: 'end' }])
  })

  test('a closed session that is on the list again is open', () => {
    expect(compare(play([{ type: 'end' }]), [entry('idle')], LATER)).toMatchObject([{ type: 'seen', status: 'done' }])
  })

  test.each([[null], [{}], ['text'], [[null, 5, {}, { sessionId: 'b' }, { sessionId: 'b', kind: 'background', state: 'blocked', cwd: '/x' }, entry('dreaming', { sessionId: 'b' })]]])('%j adds nothing', list => {
    expect(compare(EMPTY, list, LATER)).toEqual([])
  })

  test('something that is not a list closes nothing', () => {
    expect(compare(play([{ type: 'prompt', text: 'x' }]), null, LATER)).toEqual([])
  })
})

describe('asking for the list', () => {
  beforeEach(() => { vi.useFakeTimers({ now: 10_000 }) })
  afterEach(() => { vi.useRealTimers() })

  test('at the start, then only while a page is open', async () => {
    const hub = createHub(EMPTY), list = vi.fn(async () => [entry('busy')])
    let isPageOpen = false
    const stop = watchClaude(hub, { list, isNeeded: () => isPageOpen, everyMs: MINUTE })
    await vi.advanceTimersByTimeAsync(300)
    expect(hub.state().sessions).toMatchObject([{ id: 'a', status: 'working', seenOnly: true }])
    await vi.advanceTimersByTimeAsync(5 * MINUTE)
    expect(list).toHaveBeenCalledTimes(1)
    isPageOpen = true
    await vi.advanceTimersByTimeAsync(5000)
    expect(list).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(MINUTE - 5001)
    expect(list).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(5001)
    expect(list).toHaveBeenCalledTimes(3)
    stop()
    await vi.advanceTimersByTimeAsync(5 * MINUTE)
    expect(list).toHaveBeenCalledTimes(3)
  })

  test('a computer without the command goes on', async () => {
    const hub = createHub(EMPTY)
    watchClaude(hub, { list: async () => { throw new Error('ENOENT') }, isNeeded: () => true, everyMs: MINUTE })
    await vi.advanceTimersByTimeAsync(3 * MINUTE)
    expect(hub.state()).toEqual(EMPTY)
  })
})
