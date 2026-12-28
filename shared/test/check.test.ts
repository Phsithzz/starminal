import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { fromClaude, MAX_SAYS, readChange } from '../src/index'

const NOW = 1_000_000_000
const read = (value: unknown) => readChange(value, NOW)
const base = { session: 'a', at: NOW }

describe('changes from another program', () => {
  test.each([
    null, 'text', 5, [], {}, { ...base }, { at: NOW, type: 'end' }, { ...base, session: '', type: 'end' }, { ...base, session: 'x'.repeat(201), type: 'end' },
    { ...base, type: 'nothing' }, { ...base, type: 'toString' }, { session: 'a', at: 'now', type: 'end' }, { ...base, type: 'step' },
    { ...base, type: 'step', step: { kind: 'fly', target: 'a' } }, { ...base, type: 'seen', status: 'closed' }, { ...base, type: 'plan', items: 'a' },
    { ...base, type: 'agentStart', agent: {} }, { ...base, type: 'ask', ask: { kind: 'question' } }, { ...base, type: 'message' },
  ])('%j is refused', value => expect(read(value)).toBeNull())

  test('everything Claude Code really sends passes unchanged', () => {
    for (const name of ['terminal', 'vscode', 'desktop', 'headless']) {
      const lines = readFileSync(new URL(`./fixtures/${name}.jsonl`, import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l))
      const changes = lines.flatMap(({ data }) => fromClaude(data, NOW)).map(c => JSON.parse(JSON.stringify(c)))
      expect(changes.length).toBeGreaterThan(5)
      expect(changes.map(read)).toEqual(changes)
    }
  })

  test('a changed file needs a file', () => {
    const file = { path: 'a.ts', added: 1, removed: 0, at: NOW, patch: [{ sign: '+', text: 'x' }] }
    expect(read({ ...base, type: 'file', file })).toEqual({ ...base, type: 'file', file })
    expect(read({ ...base, type: 'file' })).toBeNull()
  })

  test('a message needs a sender', () => {
    expect(read({ ...base, address: 'cc-1', type: 'message', from: 'cc-2', text: 'x' })).toEqual({ ...base, address: 'cc-1', type: 'message', from: 'cc-2' })
  })

  test('the id in the app is kept when it is a usable id', () => {
    expect(read({ ...base, idInApp: 'local_9f1c', type: 'idle' })).toEqual({ ...base, idInApp: 'local_9f1c', type: 'idle' })
    expect(read({ ...base, idInApp: 7, type: 'idle' })).toEqual({ ...base, type: 'idle' })
  })

  test('unknown fields are dropped', () => {
    expect(read({ ...base, type: 'prompt', text: 'x', extra: 1, app: 'toaster', tool: {} })).toEqual({ ...base, type: 'prompt', text: 'x' })
  })

  test('long texts and lists are cut', () => {
    const c = read({ ...base, type: 'stepEnd', ok: true, step: { kind: 'edit', target: 'x'.repeat(9000) }, file: { path: 'a', added: 1, removed: 0, at: NOW, patch: Array(5000).fill({ sign: '+', text: 'y'.repeat(5000) }) } }) as any
    expect(c.step.target.length).toBeLessThanOrEqual(2000)
    expect(c.file.patch).toHaveLength(400)
    expect(c.file.patch[0].text).toHaveLength(400)
  })

  test('a file marked as secret never brings its content', () => {
    const c = read({ ...base, type: 'stepEnd', ok: true, step: { kind: 'edit', target: '.env' }, file: { path: '.env', added: 1, removed: 0, at: NOW, hidden: true, patch: [{ sign: '+', text: 'KEY=abc' }] } }) as any
    expect(c.file.patch).toEqual([])
  })

  test.each([[NOW - 61_000, NOW], [NOW + 61_000, NOW], [NOW - 5000, NOW - 5000]])('a time of %d is read as %d', (at, result) => {
    expect(read({ session: 'a', at, type: 'end' })!.at).toBe(result)
  })
})

test('the last words may be long, a prompt may not', () => {
  const length = (type: string) => (read({ ...base, type, text: 'x'.repeat(90_000) }) as { text: string }).text.length
  expect(length('says')).toBe(MAX_SAYS)
  expect(length('prompt')).toBe(2000)
})
