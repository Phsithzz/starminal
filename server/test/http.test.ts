import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { EMPTY, proofOf, type Found } from '@starminal/shared'
import { createHub, type Hub } from '../src/hub'
import { createApp } from '../src/http'

const TOKEN = 'secret-key'
let app: Server, hub: Hub, port: number, onQuit: ReturnType<typeof vi.fn<() => void>>, goTo: ReturnType<typeof vi.fn<(session: string) => Promise<Found>>>, isStranger: boolean

beforeEach(async () => {
  const root = mkdtempSync(join(tmpdir(), 'starminal-')), webDir = join(root, 'web')
  mkdirSync(join(webDir, 'assets'), { recursive: true })
  writeFileSync(join(root, 'outside.txt'), 'outside')
  writeFileSync(join(webDir, 'index.html'), '<!doctype html><html><head><title>Starminal</title></head></html>')
  writeFileSync(join(webDir, 'assets', 'a.js'), 'let a')
  hub = createHub(EMPTY, { holdMs: 0 })
  onQuit = vi.fn<() => void>()
  isStranger = false
  goTo = vi.fn(async (_: string): Promise<Found> => 'blinks')
  app = createServer(createApp({ hub, token: TOKEN, version: '1.2.3', webDir, onQuit, goTo, isOtherUser: () => isStranger }))
  await new Promise<void>(done => app.listen(0, '127.0.0.1', done))
  port = (app.address() as AddressInfo).port
})
afterEach(() => { app.closeAllConnections(); app.close() })

type Call = { method?: string; headers?: Record<string, string>; body?: string }
/** `fetch` cleans the address and the Host header, so the checks need a plain request. */
function call(path: string, { method = 'GET', headers = {}, body }: Call = {}) {
  return new Promise<{ status: number; headers: Record<string, unknown>; text: string }>((done, fail) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers }, res => {
      let text = ''
      res.setEncoding('utf8').on('data', c => { text += c }).on('end', () => done({ status: res.statusCode!, headers: res.headers, text }))
    })
    req.on('error', fail)
    req.end(body)
  })
}
const key = { authorization: `Bearer ${TOKEN}` }
const post = (body: string, headers: Record<string, string> = key) => call('/api/changes', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body })
const change = (body: object) => ({ session: 'a', at: Date.now(), ...body })

describe('who may talk to the server', () => {
  test.each([
    ['no key', {}, 401], ['a wrong key', { authorization: 'Bearer nope' }, 401], ['a longer key', { authorization: `Bearer ${TOKEN}x` }, 401],
    ['a name that points here', { ...key, host: 'evil.test' }, 403], ['another website', { ...key, origin: 'https://evil.test' }, 403],
    ['a page without an address', { ...key, origin: 'null' }, 403],
  ])('%s is refused', async (_, headers, status) => {
    expect((await post(JSON.stringify([change({ type: 'prompt', text: 'x' })]), headers)).status).toBe(status)
    expect((await call('/api/stream', { headers })).status).toBe(status)
    expect((await call('/api/quit', { method: 'POST', headers })).status).toBe(status)
    expect((await call('/api/goto', { method: 'POST', headers, body: '{"session":"a"}' })).status).toBe(status)
    expect(goTo).not.toHaveBeenCalled()
    expect(hub.state().sessions).toEqual([])
    expect(onQuit).not.toHaveBeenCalled()
  })

  test('its own page is accepted under both names', async () => {
    for (const name of ['127.0.0.1', 'localhost']) {
      const headers = { ...key, host: `${name}:${port}`, origin: `http://${name}:${port}` }
      expect((await post('[]', headers)).status).toBe(204)
    }
  })

  test('no answer lets another website read it', async () => {
    for (const path of ['/', '/api/health', '/api/stream', '/nothing']) expect((await call(path)).headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('the way in for the page', () => {
  const makePass = async () => JSON.parse((await call('/api/pass', { method: 'POST', headers: key })).text).pass as string
  const trade = (pass: unknown, headers = {}) => call('/api/key', { method: 'POST', headers, body: JSON.stringify({ pass }) })

  test('who has the key gets a pass, and the pass gives the key once', async () => {
    const pass = await makePass()
    expect(pass).not.toContain(TOKEN)
    const first = await trade(pass)
    expect(JSON.parse(first.text)).toEqual({ key: TOKEN })
    expect(first.headers['cache-control']).toBe('no-store')
    expect(await trade(pass)).toMatchObject({ status: 403, text: '' })
  })

  test('without the key there is no pass, and without a pass no key', async () => {
    expect((await call('/api/pass', { method: 'POST' })).status).toBe(401)
    for (const odd of ['made-up', '', null, {}]) expect((await trade(odd)).status).toBe(403)
    expect((await call('/api/key', { method: 'POST', body: 'no json' })).status).toBe(400)
    expect((await call('/api/key')).status).toBe(405)
  })

  test('another user who saw the pass gets nothing and does not use it up', async () => {
    const pass = await makePass()
    isStranger = true
    expect(await trade(pass)).toMatchObject({ status: 403, text: '' })
    isStranger = false
    expect((await trade(pass)).status).toBe(200)
  })

  test('another website cannot trade a pass', async () => {
    const pass = await makePass()
    expect((await trade(pass, { origin: 'https://evil.test' })).status).toBe(403)
    expect((await trade(pass, { host: 'evil.test' })).status).toBe(403)
  })
})

describe('changes', () => {
  test('reach the state, and broken ones are left out', async () => {
    const res = await post(JSON.stringify([change({ type: 'prompt', text: 'Add a map' }), { session: 'a' }, 5]))
    expect(res.status).toBe(204)
    await vi.waitFor(() => expect(hub.state().sessions[0]).toMatchObject({ id: 'a', title: 'Add a map' }))
  })

  test.each([['not JSON', '{', 400], ['not a list', '{}', 400], ['too big', `["${'x'.repeat(1024 * 1024)}"]`, 413]])('%s is refused', async (_, body, status) => {
    expect((await post(body)).status).toBe(status)
  })
})

describe('the stream', () => {
  async function open() {
    const stop = new AbortController()
    const res = await fetch(`http://127.0.0.1:${port}/api/stream`, { headers: key, signal: stop.signal })
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
    let text = ''
    return { res, stop: () => stop.abort(), async until(part: string) { while (!text.includes(part)) text += (await reader.read()).value ?? ''; return text } }
  }

  test('starts with everything, then sends each change', async () => {
    await post(JSON.stringify([change({ type: 'prompt', text: 'first' })]))
    await vi.waitFor(() => expect(hub.state().sessions).toHaveLength(1))
    const stream = await open()
    expect(stream.res.headers.get('content-type')).toBe('text/event-stream')
    expect(await stream.until('\n\n')).toMatch(/^event: state\ndata: \{"sessions":\[\{"id":"a".*"title":"first"/)
    // The page shows its button only for these.
    expect(await stream.until('event: reach')).toBeTruthy()
    expect(await stream.until('desktop')).toContain('event: reach\ndata: ["vscode","terminal","desktop","unknown"]')
    await post(JSON.stringify([change({ type: 'prompt', text: 'บรรทัด\nสอง' })]))
    expect(await stream.until('สอง')).toMatch(/event: change\ndata: \{.*"text":"บรรทัด\\nสอง"/)
    stream.stop()
    await vi.waitFor(() => expect(hub.watchers()).toBe(0))
  })
})

describe('the rest', () => {
  test('says what it is without a key', async () => {
    const res = await call('/api/health')
    expect(JSON.parse(res.text)).toEqual({ app: 'starminal', version: '1.2.3' })
  })

  test('proves that it has the key without telling it', async () => {
    const question = 'q'.repeat(36), res = await call(`/api/health?ask=${question}`)
    expect(JSON.parse(res.text)).toEqual({ app: 'starminal', version: '1.2.3', proof: await proofOf(TOKEN, port, question) })
    expect(res.text).not.toContain(TOKEN)
    for (const odd of ['', 'short', 'x'.repeat(200), '%20'.repeat(20)]) expect(JSON.parse((await call(`/api/health?ask=${odd}`)).text)).not.toHaveProperty('proof')
  })

  test('stops when asked with the key', async () => {
    expect((await call('/api/quit', { method: 'POST', headers: key })).status).toBe(204)
    expect(onQuit).toHaveBeenCalledOnce()
  })

  test('the page knows that it is live and cannot reach the internet', async () => {
    const res = await call('/')
    expect(res.text).toContain('<meta name="starminal" content="live">')
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8')
    const policy = String(res.headers['content-security-policy'])
    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).not.toMatch(/https?:|\*/)
  })

  test('sends files with their type', async () => {
    expect((await call('/assets/a.js?v=1')).headers['content-type']).toBe('text/javascript; charset=utf-8')
  })

  test.each(['/../outside.txt', '/%2e%2e/outside.txt', '/..%5coutside.txt', '/assets/../../outside.txt', '/assets', '/%', '/nothing.js', '/api/nothing', '/a%00b'])('%s is not found', async path => {
    const res = await call(path, { headers: key })
    expect(res.status).toBe(404)
    expect(res.text).not.toContain('outside')
  })

  test('without the page the server still takes changes', async () => {
    const bare = createApp({ hub, token: TOKEN, version: '1.2.3', webDir: join(tmpdir(), 'not-there'), onQuit })
    app.removeAllListeners('request').on('request', bare)
    expect((await call('/')).status).toBe(404)
    expect((await post('[]')).status).toBe(204)
  })

  test('other methods are refused', async () => {
    expect((await call('/', { method: 'POST' })).status).toBe(405)
    expect((await call('/api/changes', { headers: key })).status).toBe(405)
  })
})

describe('going to a session', () => {
  const go = (body: string) => call('/api/goto', { method: 'POST', headers: key, body })
  const settled = () => new Promise(done => setTimeout(done, 20))

  test('works for a session that is open, and tells what became of it', async () => {
    await post(JSON.stringify([change({ type: 'prompt', text: 'x' })]))
    await settled()
    const answer = await go('{"session":"a"}')
    expect([answer.status, JSON.parse(answer.text)]).toEqual([200, { found: 'blinks' }])
    expect(goTo.mock.calls).toEqual([['a']])
  })

  test('nothing happens for a session that is closed or unknown, or a request that makes no sense', async () => {
    await post(JSON.stringify([change({ type: 'prompt', text: 'x' }), { ...change({ type: 'end' }), at: Date.now() + 1 }]))
    await settled()
    for (const [body, status] of [['{"session":"a"}', 404], ['{"session":"b"}', 404], ['{"session":7}', 404], ['null', 404], ['{', 400]] as const) expect((await go(body)).status).toBe(status)
    expect((await call('/api/goto', { headers: key })).status).toBe(405)
    expect(goTo).not.toHaveBeenCalled()
  })
})
