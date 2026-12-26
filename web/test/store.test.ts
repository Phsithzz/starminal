import { beforeEach, describe, expect, test } from 'vitest'
import { EMPTY, reduce } from '@starminal/shared'
import type { ChangeBody, State } from '@starminal/shared'
import { beatOf } from '../src/app/beats'
import { createApp } from '../src/app/store'
import { countFor, matches, sortForList } from '../src/lib/sessions'

const at = (session: string, time: number, body: ChangeBody) => ({ session, at: time, name: session, ...body })
const edit = (path: string): ChangeBody => ({
  type: 'stepEnd', ok: true, step: { kind: 'edit', target: path }, file: { path, added: 1, removed: 0, at: 0, patch: [{ sign: '+', text: 'x' }] },
})
const sample: State = [
  at('done-old', 1, { type: 'start' }), at('done-new', 5, { type: 'start' }),
  at('work', 2, { type: 'prompt', text: 'w' }), at('work', 3, edit('a.ts')),
  at('ask-new', 9, { type: 'waiting' }), at('ask-old', 4, { type: 'waiting' }),
  at('gone', 6, { type: 'end' }),
].reduce(reduce, EMPTY)

let app: ReturnType<typeof createApp>
beforeEach(() => { app = createApp(); app.getState().load(sample) })
const now = () => app.getState()

describe('zoom levels', () => {
  test('up goes from a file to its session, then to all sessions', () => {
    now().pick('work'); now().openFile('a.ts')
    expect(now()).toMatchObject({ selected: 'work', file: 'a.ts' })
    now().up()
    expect(now()).toMatchObject({ selected: 'work', file: null })
    now().up()
    expect(now()).toMatchObject({ selected: null, file: null })
    now().up()
    expect(now().selected).toBeNull()
  })

  test('picking another session leaves the file', () => {
    now().pick('work'); now().openFile('a.ts'); now().pick('done-new')
    expect(now()).toMatchObject({ selected: 'done-new', file: null })
  })

  test('a selected session that disappears returns to all sessions', () => {
    now().pick('work'); now().openFile('a.ts')
    now().load({ ...sample, sessions: sample.sessions.filter(s => s.id !== 'work') })
    expect(now()).toMatchObject({ selected: null, file: null })
  })

  test('a closed session leaves the page on its own', () => {
    now().pick('gone')
    now().prune(6 + 11 * 60_000)
    expect(now().data.sessions.map(s => s.id)).not.toContain('gone')
    expect(now().selected).toBeNull()
  })
})

describe('the code panel', () => {
  test('stays closed on the next planet too, until the user asks for code', () => {
    now().pick('work'); now().openFile('a.ts'); now().showCode(false)
    expect(now()).toMatchObject({ selected: 'work', file: null, code: false })
    now().pick('done-new'); now().pick('work')
    now().change(at('work', 20, edit('b.ts')))
    expect(now().code).toBe(false)
    now().showCode(true)
    expect(now()).toMatchObject({ file: null, code: true })
  })

  test('a click on a file opens it again, going out of a file does not', () => {
    now().pick('work'); now().showCode(false); now().openFile(null)
    expect(now().code).toBe(false)
    now().openFile('a.ts')
    expect(now()).toMatchObject({ file: 'a.ts', code: true })
  })
})

describe('alerts', () => {
  test('a session that starts to wait raises an alert once', () => {
    now().change(at('work', 20, { type: 'waiting' }))
    expect(now().alert).toBe('work')
    now().dismiss()
    now().change(at('work', 21, { type: 'usage', costUsd: 1 }))
    expect(now().alert).toBeNull()
  })

  test('sessions that already waited when the page opened raise none', () => expect(now().alert).toBeNull())

  test('the alert goes away when the user answers', () => {
    now().change(at('work', 20, { type: 'waiting' }))
    now().change(at('work', 22, { type: 'working' }))
    expect(now().alert).toBeNull()
  })
})

describe('the list', () => {
  test('sessions that need the user come first, the longest wait on top', () => {
    expect(sortForList(sample.sessions).map(s => s.id)).toEqual(['ask-old', 'ask-new', 'work', 'done-new', 'done-old', 'gone'])
  })

  test('closed sessions count as done', () => {
    expect(['all', 'working', 'waiting', 'done'].map(f => countFor(f as never, sample.sessions))).toEqual([6, 1, 2, 3])
    expect(sample.sessions.filter(s => matches('done', s)).map(s => s.id)).toContain('gone')
  })
})

describe('beats for the 3D scene', () => {
  test('starts, edits and test results become beats', () => {
    expect(beatOf(at('a', 1, { type: 'step', step: { kind: 'read', target: 'x' } }))).toEqual({ session: 'a', kind: 'read' })
    expect(beatOf(at('a', 1, edit('x')))).toEqual({ session: 'a', kind: 'edit' })
    expect(beatOf(at('a', 1, { type: 'file', file: { path: 'x', added: 1, removed: 0, at: 0, patch: [] } }))).toEqual({ session: 'a', kind: 'edit' })
    expect(beatOf(at('a', 1, { type: 'stepEnd', ok: false, step: { kind: 'test', target: 'x' } }))).toEqual({ session: 'a', kind: 'test', ok: false })
  })

  test('a test that has only started has no result yet, and nothing else beats', () => {
    expect(beatOf(at('a', 1, { type: 'step', step: { kind: 'test', target: 'x' } }))).toBeNull()
    expect(beatOf(at('a', 1, { type: 'step', step: { kind: 'edit', target: 'x' } }))).toBeNull()
    expect(beatOf(at('a', 1, { type: 'usage' }))).toBeNull()
  })
})

test('the page starts in English', () => expect(app.getState().lang).toBe('en'))
