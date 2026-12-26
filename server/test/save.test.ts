import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test, vi } from 'vitest'
import { EMPTY, reduce } from '@starminal/shared'
import type { ChangeBody, State } from '@starminal/shared'
import { readSaved, saveSoon } from '../src/save'

const MINUTE = 60_000
const play = (...bodies: ChangeBody[]): State => bodies.reduce((s, b, i) => reduce(s, { session: 'a', at: 1000 + i, name: 'shop', ...b }), EMPTY)
let dir: string, file: string
beforeEach(() => {
  vi.useFakeTimers({ now: 5000 })
  dir = mkdtempSync(join(tmpdir(), 'starminal-'))
  file = join(dir, 'state.json')
})

test('many changes are written once, and what is read is what was saved', () => {
  let state = EMPTY, asked = 0
  const saver = saveSoon(file, () => { asked++; return state })
  state = play({ type: 'prompt', text: 'x' })
  for (let i = 0; i < 50; i++) saver.touch()
  vi.advanceTimersByTime(1000)
  expect(asked).toBe(1)
  expect(readSaved(file, 6000)).toEqual(state)
  expect(readdirSync(dir)).toEqual(['state.json'])
})

test('flush writes at once, and only when something changed', () => {
  const saver = saveSoon(file, () => EMPTY)
  saver.flush()
  expect(readdirSync(dir)).toEqual([])
  saver.touch()
  saver.flush()
  expect(readdirSync(dir)).toEqual(['state.json'])
})

test('a folder that is gone does not stop the server', () => {
  const saver = saveSoon(join(dir, 'gone', 'state.json'), () => EMPTY)
  saver.touch()
  expect(() => saver.flush()).not.toThrow()
})

test.each([['missing', null], ['damaged', '{"v":1,"sess'], ['empty', ''], ['from another version', '{"v":99,"sessions":[],"limits":[]}'], ['of another shape', '{"v":1,"at":1,"sessions":[{"id":5}],"limits":{}}']])(
  'a file that is %s means a fresh start', (_, text) => {
    if (text !== null) writeFileSync(file, text)
    expect(readSaved(file, 6000)).toEqual(EMPTY)
  })

test('after a long break nobody can say that a session still works', () => {
  const saver = saveSoon(file, () => play({ type: 'prompt', text: 'x' }, { type: 'agentStart', agent: { id: '1', type: 'Explore' } }))
  saver.touch()
  saver.flush()
  expect(readSaved(file, 5000 + MINUTE).sessions[0]!.status).toBe('working')
  expect(readSaved(file, 5000 + 3 * MINUTE).sessions[0]).toMatchObject({ status: 'done', title: 'x', agents: [] })
  expect(readSaved(file, 5000 + 8 * 24 * 60 * MINUTE).sessions).toEqual([])
  expect(readFileSync(file, 'utf8')).toContain('"v":1')
})
