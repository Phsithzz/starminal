import { beforeEach, describe, expect, test, vi } from 'vitest'
import { EMPTY } from '@starminal/shared'
import type { Change } from '@starminal/shared'
import { createHub } from '../src/hub'

const at = (time: number, body: object): Change => ({ session: 'a', at: time, ...body }) as Change
const prompt = (time: number, text: string) => at(time, { type: 'prompt', text })

beforeEach(() => { vi.useFakeTimers() })

describe('the hub', () => {
  test('uses changes in the order they happened, not in the order they came', () => {
    const hub = createHub(EMPTY), seen: string[] = []
    hub.watch(c => seen.push(c.type))
    hub.push([at(30, { type: 'turnEnd' })])
    hub.push([prompt(10, 'x'), at(20, { type: 'working' })])
    expect(hub.state().sessions).toEqual([])
    vi.advanceTimersByTime(200)
    expect(seen).toEqual(['prompt', 'working', 'turnEnd'])
    expect(hub.state().sessions[0]!.status).toBe('done')
  })

  test('keeps changes of the same moment in the order they came', () => {
    const hub = createHub(EMPTY), seen: string[] = []
    hub.watch(c => seen.push(c.type))
    hub.push([at(10, { type: 'says', text: 'a' }), at(10, { type: 'turnEnd' })])
    vi.advanceTimersByTime(200)
    expect(seen).toEqual(['says', 'turnEnd'])
  })

  test('every change waits for older ones, and no longer', () => {
    const hub = createHub(EMPTY), title = () => hub.state().sessions[0]?.title
    hub.push([prompt(20, 'second')])
    vi.advanceTimersByTime(190)
    hub.push([prompt(30, 'third')])
    hub.push([prompt(10, 'first')])
    vi.advanceTimersByTime(10)
    expect(title()).toBe('second')
    vi.advanceTimersByTime(189)
    expect(title()).toBe('second')
    vi.advanceTimersByTime(1)
    expect(title()).toBe('third')
  })

  test('a new watcher does not get what is already in the state', () => {
    const hub = createHub(EMPTY), seen: Change[] = []
    hub.push([prompt(10, 'x')])
    vi.advanceTimersByTime(200)
    expect(hub.state().sessions).toHaveLength(1)
    const stop = hub.watch(c => seen.push(c))
    expect(hub.watchers()).toBe(1)
    hub.push([at(20, { type: 'turnEnd' })])
    vi.advanceTimersByTime(200)
    stop()
    expect(hub.watchers()).toBe(0)
    hub.push([at(30, { type: 'end' })])
    vi.advanceTimersByTime(200)
    expect(seen.map(c => c.type)).toEqual(['turnEnd'])
  })

  test('one broken watcher does not stop the others', () => {
    const hub = createHub(EMPTY), seen: Change[] = []
    hub.watch(() => { throw new Error('gone') })
    hub.watch(c => seen.push(c))
    hub.push([prompt(10, 'x')])
    vi.advanceTimersByTime(200)
    expect(seen).toHaveLength(1)
  })

  test('drops sessions that ended long ago', () => {
    const hub = createHub(EMPTY)
    hub.push([prompt(10, 'x'), at(20, { type: 'end' })])
    vi.advanceTimersByTime(200)
    hub.prune(20 + 11 * 60_000)
    expect(hub.state().sessions).toEqual([])
  })
})
