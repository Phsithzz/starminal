import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { Change, State } from '@starminal/shared'
import { openHome, type Home } from '@starminal/server/home'
import { look } from '@starminal/server/single'
import { idOf } from '../../server/src/http'
import { serve } from '../../server/src/serve'

const SEND = resolve(import.meta.dirname, '../starminal/dist/send.mjs')
const VERSION = JSON.parse(readFileSync(resolve(import.meta.dirname, '../starminal/.claude-plugin/plugin.json'), 'utf8')).version as string

let root: string, home: Home, port: number
const after: (() => unknown)[] = []
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'starminal-'))
  home = openHome(join(root, 'home'))
  port = 20_000 + Math.floor(Math.random() * 20_000)
  after.push(() => fetch(`http://127.0.0.1:${port}/api/quit`, { method: 'POST', headers: { authorization: `Bearer ${home.token}` } }).catch(() => {}))
})
afterEach(async () => { for (const f of after.splice(0).reverse()) await f() })

/** Runs the hook the way Claude Code does. The PATH has no `claude`, so the real sessions of this computer stay out. */
function send(input: object | string) {
  const child = spawn(process.execPath, [SEND], {
    env: { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, TEMP: process.env.TEMP, PATH: dirname(process.execPath), STARMINAL_HOME: home.dir, STARMINAL_PORT: String(port), CLAUDE_CODE_ENTRYPOINT: 'cli' },
  })
  let output = ''
  child.stdout.on('data', d => { output += d })
  child.stderr.on('data', d => { output += d })
  child.stdin.end(typeof input === 'string' ? input : JSON.stringify({ session_id: 'a', cwd: join(root, 'shop'), ...input }))
  const from = Date.now()
  return new Promise<{ code: number | null; output: string; took: number }>(done => child.on('close', code => done({ code, output, took: Date.now() - from })))
}
const prompt = (session_id: string, text = 'x') => ({ session_id, hook_event_name: 'UserPromptSubmit', prompt: text })

async function state(): Promise<State> {
  const stop = new AbortController()
  const res = await fetch(`http://127.0.0.1:${port}/api/stream`, { headers: { authorization: `Bearer ${home.token}` }, signal: stop.signal })
  const reader = res.body!.getReader(), text = new TextDecoder()
  let all = ''
  while (!all.includes('\n\n')) all += text.decode((await reader.read()).value, { stream: true })
  stop.abort()
  return JSON.parse(all.split('\ndata: ')[1]!.split('\n\n')[0]!)
}

/** Stands in for the server and keeps what it is sent. */
async function listen(answer: (send: (status: number) => void) => void = send => send(204)) {
  const bodies: string[] = []
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', d => { body += d }).on('end', () => {
      if (req.url === '/api/health') return res.end(JSON.stringify({ app: 'starminal', version: VERSION, id: idOf(home.token) }))
      bodies.push(body)
      answer(status => res.writeHead(status).end())
    })
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  after.push(() => { server.closeAllConnections(); server.close() })
  writeFileSync(home.infoFile, JSON.stringify({ port: (server.address() as AddressInfo).port, pid: 1, version: VERSION }))
  return { bodies, changes: () => bodies.flatMap(b => JSON.parse(b) as Change[]) }
}

describe('without a server', () => {
  test('the first event starts it and still arrives', async () => {
    expect(await send(prompt('a', 'Add a map'))).toMatchObject({ code: 0, output: '' })
    await expect.poll(async () => (await state()).sessions).toMatchObject([{ id: 'a', name: 'shop', app: 'terminal', title: 'Add a map', status: 'working' }])
  })

  test('five at the same moment start one server and none gets lost', async () => {
    const results = await Promise.all(['a', 'b', 'c', 'd', 'e'].map(id => send(prompt(id))))
    expect(results.map(r => r.code)).toEqual([0, 0, 0, 0, 0])
    await expect.poll(async () => (await state()).sessions.map(s => s.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(await look(port + 1, home)).toBe('free')
  })

  test('the end of a session does not start it', async () => {
    expect(await send({ hook_event_name: 'SessionEnd' })).toMatchObject({ code: 0, output: '' })
    expect(await look(port, home)).toBe('free')
  })

  test.each([['nothing', ''], ['half an event', '{"session_id":'], ['a list', '[]'], ['an unknown event', '{"session_id":"a","hook_event_name":"New"}'], ['no session', '{"hook_event_name":"Stop"}']])(
    '%s is ignored in silence', async (_, input) => {
      expect(await send(input)).toMatchObject({ code: 0, output: '' })
      expect(await look(port, home)).toBe('free')
    })
})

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

describe('a server that does not help', () => {
  test('one that never answers gets the event once, and the hook gives up soon', async () => {
    const { bodies } = await listen(() => {})
    const result = await send(prompt('a'))
    expect(result).toMatchObject({ code: 0, output: '' })
    expect(result.took).toBeLessThan(6000)
    expect(bodies).toHaveLength(1)
  })

  test('one that cannot start is not tried again at once', async () => {
    mkdirSync(home.infoFile)
    expect(await send(prompt('a'))).toMatchObject({ code: 0, output: '' })
    const second = await send(prompt('a'))
    expect(second).toMatchObject({ code: 0, output: '' })
    expect(second.took).toBeLessThan(2000)
  })

  test('one from an older plugin is replaced when a session starts', async () => {
    const old = await serve({ home, port, version: '0.0.0' })
    expect(await send({ hook_event_name: 'SessionStart', source: 'startup' })).toMatchObject({ code: 0, output: '' })
    await old!.stopped
    expect(await look(port, home)).toEqual({ version: VERSION })
    await expect.poll(async () => (await state()).sessions).toHaveLength(1)
  })
})
