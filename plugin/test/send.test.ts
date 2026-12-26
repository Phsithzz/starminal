import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { look } from '@starminal/server/single'
import { home, listen, port, prompt, root, send } from './world'

describe('what is sent', () => {
  test('nothing of a secret file and nothing of the rest of a file', async () => {
    const { bodies, changes } = await listen()
    const write = (file_path: string, content: string) => send({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path, content }, tool_response: { type: 'create', content, structuredPatch: [] } })
    await write(join(root, 'shop', '.env'), 'KEY=abc123')
    await send({
      hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: join(root, 'shop', 'a.ts') },
      tool_response: { originalFile: 'the whole old file', structuredPatch: [{ lines: ['-old', '+new'] }] },
    })
    await send({ hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: 'b.ts' }, tool_response: { file: { content: 'read content' } } })
    expect(changes().map(c => c.type)).toEqual(['stepEnd', 'stepEnd', 'stepEnd'])
    expect(changes()[1]).toMatchObject({ app: 'terminal', name: 'shop', file: { path: 'a.ts', added: 1, removed: 1 } })
    expect(bodies.join()).not.toMatch(/abc123|whole old file|read content/)
  })

  test('one name for a file, wherever Claude moves', async () => {
    const { changes } = await listen()
    const edit = (cwd: string) => send({ cwd, hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: join(root, 'shop', 'web', 'a.ts') }, tool_response: { structuredPatch: [{ lines: ['+new'] }] } }, { CLAUDE_PROJECT_DIR: join(root, 'shop') })
    await edit(join(root, 'shop'))
    await edit(join(root, 'shop', 'web'))
    expect(changes()).toMatchObject([{ name: 'shop', file: { path: 'web/a.ts' } }, { name: 'shop', file: { path: 'web/a.ts' } }])
  })

  test('the time when it happened, not when it arrived', async () => {
    const { changes } = await listen()
    const before = Date.now()
    const { took } = await send(prompt('a'))
    expect(changes()[0]!.at).toBeGreaterThanOrEqual(before - 5)
    expect(changes()[0]!.at).toBeLessThan(before + took)
  })

  test('the parent of a fork, with its first prompt', async () => {
    const { changes } = await listen()
    mkdirSync(join(root, 'talks'))
    const transcript_path = join(root, 'talks', 'a.jsonl')
    await send({ hook_event_name: 'SessionStart', source: 'fork', transcript_path })
    writeFileSync(transcript_path, `{"type":"mode"}\n${JSON.stringify({ type: 'derived-from', sessions: [{ id: 'p', via: 'fork' }] })}\n${'x'.repeat(200_000)}`)
    await send({ ...prompt('a'), transcript_path })
    expect(changes()).toMatchObject([{ type: 'start' }, { type: 'start', parentId: 'p' }, { type: 'prompt' }])
  })
})

describe('what is not an event', () => {
  test.each([['nothing', ''], ['half an event', '{"session_id":'], ['a list', '[]'], ['an unknown event', '{"session_id":"a","hook_event_name":"New"}'], ['no session', '{"hook_event_name":"Stop"}']])(
    '%s is ignored in silence', async (_, input) => {
      expect(await send(input)).toMatchObject({ code: 0, output: '' })
      expect(await look(port, home)).toBe('free')
    })
})
