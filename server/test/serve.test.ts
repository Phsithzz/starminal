import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, get, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { newQuestion } from '@starminal/shared'
import { openHome, type Home } from '../src/home'
import { serve, type Running } from '../src/serve'
import { look, takePort } from '../src/single'

let home: Home, port: number
const open: { stop(): unknown }[] = []
/** A free place with room for the next ports after it. Windows keeps blocks of the ports from 49152 on for itself. */
beforeEach(() => {
  home = openHome(join(mkdtempSync(join(tmpdir(), 'starminal-')), 'home'))
  port = 40_000 + Math.floor(Math.random() * 9_000)
})
afterEach(async () => { for (const s of open.splice(0)) await s.stop() })

async function start(version = '1.0.0', more: object = {}): Promise<Running | null> {
  const running = await serve({ home, port, version, ...more })
  if (running) open.push(running)
  return running
}
async function other(body: string): Promise<Server> {
  const server = createServer((_, res) => res.end(body))
  await new Promise<void>(done => server.listen(port, '127.0.0.1', done))
  open.push({ stop: () => new Promise(done => { server.closeAllConnections(); server.close(done) }) })
  return server
}
const versionAt = async (p: number) => ((await (await fetch(`http://127.0.0.1:${p}/api/health`)).json()) as { version: string }).version
const send = (p: number, ...changes: object[]) => fetch(`http://127.0.0.1:${p}/api/changes`, {
  method: 'POST', headers: { authorization: `Bearer ${home.token}` }, body: JSON.stringify(changes.map(c => ({ session: 'a', at: Date.now(), ...c }))),
})
const info = () => JSON.parse(readFileSync(home.infoFile, 'utf8'))

test('five that start together end up as one', async () => {
  const all = await Promise.all([1, 2, 3, 4, 5].map(() => start()))
  const running = all.filter(r => r !== null)
  expect(running).toHaveLength(1)
  expect(running[0]!.port).toBe(port)
  expect(info()).toEqual({ port, pid: process.pid, version: '1.0.0' })
})

test('a newer version takes the place of an older one, and keeps what it just heard', async () => {
  await start('1.9.0')
  await send(port, { type: 'prompt', text: 'Add a map' })
  const fresh = await start('1.10.0')
  expect(fresh!.port).toBe(port)
  expect(await versionAt(port)).toBe('1.10.0')
  expect(fresh!.hub.state().sessions[0]!.title).toBe('Add a map')
})

test('an older version leaves a newer one alone', async () => {
  await start('1.10.0')
  expect(await start('1.9.0')).toBeNull()
  expect(await versionAt(port)).toBe('1.10.0')
})

test('another program on the port is left alone', async () => {
  await other('hello')
  expect((await start())!.port).toBe(port + 1)
  expect(await (await fetch(`http://127.0.0.1:${port}/`)).text()).toBe('hello')
})

test('the Starminal of another person on this computer is left alone', async () => {
  await other(JSON.stringify({ app: 'starminal', version: '0.0.1', proof: 'someone-else' }))
  expect((await start())!.port).toBe(port + 1)
})

test('an answer that somebody kept from the real server is worth nothing later', async () => {
  const running = (await start())!, kept = await (await fetch(`http://127.0.0.1:${port}/api/health?ask=${newQuestion()}`)).text()
  expect(await look(port, home)).toEqual({ version: '1.0.0' })
  await running.stop()
  await other(kept)
  expect(await look(port, home)).toBe('other')
})

test('one that runs on another port is found', async () => {
  const busy = await other('hello')
  expect((await start())!.port).toBe(port + 1)
  await new Promise(done => { busy.closeAllConnections(); busy.close(done) })
  expect(await start()).toBeNull()
})

test('old notes about a server that is gone do not matter', async () => {
  writeFileSync(home.infoFile, JSON.stringify({ port: port + 5, pid: 1, version: '9.9.9' }))
  expect((await start())!.port).toBe(port)
})

test('a whole block of ports that the system keeps for itself is no reason to give up', async () => {
  const server = createServer(), listen = server.listen.bind(server) as (...args: unknown[]) => Server
  server.listen = ((p: number, ...rest: unknown[]) => {
    if (p < port || p >= port + 100) return listen(p, ...rest)
    queueMicrotask(() => server.emit('error', Object.assign(new Error('kept'), { code: 'EACCES' })))
    return server
  }) as typeof server.listen
  open.push({ stop: () => server.close() })
  const taken = await takePort(server, { home, port, version: '1.0.0' })
  expect(taken).not.toBeNull()
  expect(server.address()).toMatchObject({ port: taken })
})

test('stops by itself when nobody needs it, and not before', async () => {
  const running = (await start('1.0.0', { idleMs: 300, tickMs: 20 }))!
  // `fetch` closes a stream that nobody reads as soon as memory is cleaned up, so the page is a plain request.
  const page = get(`http://127.0.0.1:${port}/api/stream`, { headers: { authorization: `Bearer ${home.token}` } }, res => res.resume())
  let isCut = false
  page.on('error', () => {}).on('close', () => { isCut = true })
  await new Promise(done => setTimeout(done, 500))
  expect(isCut).toBe(false)
  expect(await versionAt(port)).toBe('1.0.0')
  page.destroy()
  await running.stopped
  await expect(fetch(`http://127.0.0.1:${port}/api/health`)).rejects.toThrow()
}, 10_000)

test('shows sessions that were open before it started', async () => {
  const list = async () => [{ sessionId: 'b', cwd: '/home/me/blog', status: 'idle', startedAt: 5 }]
  const running = (await start('1.0.0', { list }))!
  await expect.poll(() => running.hub.state().sessions).toMatchObject([{ id: 'b', name: 'blog', seenOnly: true }])
})

test('stops when asked, even with a page open', async () => {
  const running = (await start())!, headers = { authorization: `Bearer ${home.token}` }
  await fetch(`http://127.0.0.1:${port}/api/stream`, { headers })
  await fetch(`http://127.0.0.1:${port}/api/quit`, { method: 'POST', headers })
  await running.stopped
})
