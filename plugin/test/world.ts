import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, beforeEach } from 'vitest'
import { proofOf, type Change, type State } from '@starminal/shared'
import { openHome, type Home } from '@starminal/server/home'

const SEND = resolve(import.meta.dirname, '../starminal/dist/send.mjs')
export const VERSION = JSON.parse(readFileSync(resolve(import.meta.dirname, '../starminal/.claude-plugin/plugin.json'), 'utf8')).version as string

/** A home folder and a port of its own for each test. */
export let root: string, home: Home, port: number
const after: (() => unknown)[] = []
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'starminal-'))
  home = openHome(join(root, 'home'))
  port = 20_000 + Math.floor(Math.random() * 20_000)
  after.push(() => fetch(`http://127.0.0.1:${port}/api/quit`, { method: 'POST', headers: { authorization: `Bearer ${home.token}` } }).catch(() => {}))
})
afterEach(async () => { for (const f of after.splice(0).reverse()) await f() })

/** Runs the hook the way Claude Code does. The PATH has no `claude`, so the real sessions of this computer stay out. */
export function send(input: object | string, env: NodeJS.ProcessEnv = {}) {
  const child = spawn(process.execPath, [SEND], {
    env: { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, TEMP: process.env.TEMP, PATH: dirname(process.execPath), STARMINAL_HOME: home.dir, STARMINAL_PORT: String(port), CLAUDE_CODE_ENTRYPOINT: 'cli', ...env },
  })
  let output = ''
  child.stdout.on('data', d => { output += d })
  child.stderr.on('data', d => { output += d })
  child.stdin.end(typeof input === 'string' ? input : JSON.stringify({ session_id: 'a', cwd: join(root, 'shop'), ...input }))
  const from = Date.now()
  return new Promise<{ code: number | null; output: string; took: number }>(done => child.on('close', code => done({ code, output, took: Date.now() - from })))
}
export const prompt = (session_id: string, text = 'x') => ({ session_id, hook_event_name: 'UserPromptSubmit', prompt: text })

export async function state(): Promise<State> {
  const stop = new AbortController()
  const res = await fetch(`http://127.0.0.1:${port}/api/stream`, { headers: { authorization: `Bearer ${home.token}` }, signal: stop.signal })
  const reader = res.body!.getReader(), text = new TextDecoder()
  let all = ''
  while (!all.includes('\n\n')) all += text.decode((await reader.read()).value, { stream: true })
  stop.abort()
  return JSON.parse(all.split('\ndata: ')[1]!.split('\n\n')[0]!)
}

/** Stands in for the server and keeps what it is sent. With another key it is the server of somebody else. */
export async function listen(answer: (send: (status: number) => void) => void = send => send(204), token = home.token) {
  const bodies: string[] = [], keys: string[] = []
  const server = createServer((req, res) => {
    let body = ''
    if (req.headers.authorization) keys.push(req.headers.authorization)
    req.on('data', d => { body += d }).on('end', async () => {
      const [path, question = ''] = req.url!.split('?ask=')
      if (path === '/api/health') return res.end(JSON.stringify({ app: 'starminal', version: VERSION, proof: await proofOf(token, req.socket.localPort!, question) }))
      bodies.push(body)
      answer(status => res.writeHead(status).end())
    })
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  after.push(() => { server.closeAllConnections(); server.close() })
  writeFileSync(home.infoFile, JSON.stringify({ port: (server.address() as AddressInfo).port, pid: 1, version: VERSION }))
  return { bodies, keys, changes: () => bodies.flatMap(b => JSON.parse(b) as Change[]) }
}
