import { expect, test, vi } from 'vitest'
import { proofOf } from '@starminal/shared'
import { register } from '../src/usage'

const KEY = 'k'.repeat(43)
const MEASURE = { context: { percent: 9, tokens: 86383 }, rateLimits: [{ kind: 'five_hour', percentUsed: 43, resetsAt: '2026-12-26T12:00:00.000Z' }], cost: { usd: 0.4 }, changed: ['context'] }

/** The parts of Claude Code that the module uses. */
function engine(more: { files?: Record<string, string>; env?: Record<string, string>; fetch?: () => Promise<{ status: number }>; health?: string } = {}) {
  const files = more.files ?? { 'C:\\Users\\me/.starminal/token': KEY, 'C:\\Users\\me/.starminal/server.json': '{"port":47705}' }
  const env: Record<string, string> = more.env ?? { USERPROFILE: 'C:\\Users\\me', HOME: '/c/Users/me' }
  const prove = async (url: URL) => JSON.stringify({ app: 'starminal', proof: await proofOf(KEY, Number(url.port), url.searchParams.get('ask')!) })
  const answer = more.fetch ?? (async (url: string) => url.includes('/health') ? { status: 200, text: more.health ?? await prove(new URL(url)) } : { status: 204 })
  const fetched = vi.fn(answer as (url: string, init?: object) => Promise<{ status: number }>)
  const hooks: Record<string, Function> = {}
  register(((name: string, hook: Function) => { hooks[name] = hook }) as never)
  const $ = {
    env: { get: async (name: string) => env[name] },
    fs: { read: async (path: string) => { if (!(path in files)) throw new Error('missing'); return files[path]! } },
    http: { fetch: fetched },
    session: { id: async () => 's1', cwd: async () => 'C:\\work\\shop' },
  }
  const fire = async (name: string, e: object) => {
    const next = vi.fn(async (x: object) => ({ echo: x }))
    return { result: await hooks[name]!($, e, next), next }
  }
  const sent = () => fetched.mock.calls.filter(([, init]: any) => init?.headers).map(([url, init]: any) => ({ url, key: init.headers.Authorization, changes: JSON.parse(init.body) }))
  return { hooks, fire, sent, fetched }
}

test('hears only what the session uses and does, never a tool call', () => {
  expect(Object.keys(engine().hooks).sort()).toEqual(['session.measure', 'session.state'])
})

test('sends the limits, context and cost to the server on this computer', async () => {
  const { fire, sent } = engine()
  await fire('session.measure', MEASURE)
  expect(sent()).toMatchObject([{
    url: 'http://127.0.0.1:47705/api/changes', key: `Bearer ${KEY}`,
    changes: [{ session: 's1', name: 'shop', type: 'usage', context: { percent: 9 }, costUsd: 0.4, limits: [{ kind: 'five_hour', percentUsed: 43 }] }],
  }])
})

test('sends when the session begins to wait', async () => {
  const { fire, sent } = engine()
  await fire('session.state', { status: 'waiting', waitingFor: 'permission prompt' })
  expect(sent()[0]!.changes).toMatchObject([{ type: 'waiting' }])
})

test.each([
  ['all is well', {}],
  ['Starminal was never open', { files: {} }],
  ['the note is damaged', { files: { 'C:\\Users\\me/.starminal/token': KEY, 'C:\\Users\\me/.starminal/server.json': '{' } }],
  ['the server is gone', { fetch: async () => { throw new Error('refused') } }],
  ['there is no home folder', { env: {} }],
])('passes the event on unchanged when %s', async (_, more) => {
  const { result, next } = await engine(more).fire('session.measure', MEASURE)
  expect(next).toHaveBeenCalledExactlyOnceWith(MEASURE)
  expect(result).toEqual({ echo: MEASURE })
})

test('sends nothing when the port is not a port', async () => {
  const { fire, fetched } = engine({ files: { 'C:\\Users\\me/.starminal/token': KEY, 'C:\\Users\\me/.starminal/server.json': '{"port":"1@evil.test"}' } })
  await fire('session.measure', MEASURE)
  expect(fetched).not.toHaveBeenCalled()
})

test('sends neither numbers nor the key to another program on the port', async () => {
  const kept = JSON.stringify({ app: 'starminal', proof: await proofOf(KEY, 47705, 'an older question') })
  for (const health of ['{"app":"starminal","proof":"other"}', kept, 'hello', '']) {
    const { fire, sent } = engine({ health })
    await fire('session.measure', MEASURE)
    expect(sent()).toEqual([])
  }
})

test('finds the folder on every system, or where the user put it', async () => {
  for (const [env, dir] of [[{ HOME: '/home/me' }, '/home/me/.starminal'], [{ HOME: '/home/me', STARMINAL_HOME: '/data/s' }, '/data/s']] as const) {
    const { fire, sent } = engine({ env, files: { [`${dir}/token`]: KEY, [`${dir}/server.json`]: '{"port":47700}' } })
    await fire('session.state', { status: 'idle' })
    expect(sent()).toHaveLength(1)
  }
})
