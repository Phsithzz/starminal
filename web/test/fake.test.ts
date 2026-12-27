import { expect, test, vi } from 'vitest'
import { fakeState, playFake, reduce } from '@starminal/shared'
import type { Change } from '@starminal/shared'

const NOW = Date.parse('2026-01-01T12:00:00Z')

test('the sample data covers every state a card can be in', () => {
  const { sessions, limits } = fakeState(NOW)
  expect(new Set(sessions.map(s => s.status))).toEqual(new Set(['working', 'waiting', 'done', 'closed']))
  expect(new Set(sessions.map(s => s.app))).toEqual(new Set(['terminal', 'vscode', 'desktop', 'headless']))
  expect(sessions.some(s => s.parentId && sessions.some(p => p.id === s.parentId))).toBe(true)
  expect(sessions.some(s => s.heard?.some(h => sessions.some(o => o.id === h.from)))).toBe(true)
  expect(sessions.some(s => !s.plan)).toBe(true)
  expect(sessions.some(s => s.agents.length > 1)).toBe(true)
  expect(sessions.some(s => s.files.some(f => f.hidden))).toBe(true)
  expect(sessions.some(s => s.files.some(f => f.cut))).toBe(true)
  expect(sessions.some(s => s.title.length > 160)).toBe(true)
  expect(limits.map(l => l.kind)).toEqual(['five_hour', 'seven_day'])
  expect(sessions.every(s => s.startedAt <= s.lastEventAt && s.lastEventAt <= NOW)).toBe(true)
})

test('the sample speaks English, the language a visitor of the demo sees first', () => {
  vi.useFakeTimers({ now: NOW })
  const seen: Change[] = []
  const stop = playFake(c => seen.push(c))
  vi.advanceTimersByTime(60_000)
  stop()
  vi.useRealTimers()
  // The sign of the baht, a price, is no word.
  expect(JSON.stringify([fakeState(NOW), seen]).replaceAll('฿', '').match(/[\u0e00-\u0e7f]+/g)).toBeNull()
})

test('the sample keeps moving, makes one session ask, and stops when told to', () => {
  vi.useFakeTimers({ now: NOW })
  const seen: Change[] = []
  const stop = playFake(c => seen.push(c))
  vi.advanceTimersByTime(30_000)
  expect(seen.some(c => c.type === 'stepEnd' && c.file)).toBe(true)
  expect(seen.some(c => c.type === 'stepEnd' && c.step.kind === 'test' && !c.ok)).toBe(true)
  expect(seen.some(c => c.type === 'waiting')).toBe(true)
  expect(new Set(seen.flatMap(c => (c.type === 'message' ? [c.from] : []))).size).toBe(2)
  const known = fakeState(NOW).sessions.map(s => s.id)
  expect(seen.reduce(reduce, fakeState(NOW)).sessions.map(s => s.id)).toEqual(known)
  stop()
  const count = seen.length
  vi.advanceTimersByTime(60_000)
  expect(seen).toHaveLength(count)
  vi.useRealTimers()
})
