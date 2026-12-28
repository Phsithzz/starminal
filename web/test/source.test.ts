import { describe, expect, test, vi } from 'vitest'
import { EMPTY, proofOf } from '@starminal/shared'
import type { Change, State } from '@starminal/shared'
import type { Link } from '../src/lib/link'
import type { Reach } from '../src/lib/reach'
import { liveSource } from '../src/source/live'
import { pickSource } from '../src/source/pick'
import { readEvents } from '../src/source/sse'

describe('reading the stream', () => {
  const read = (...chunks: string[]) => {
    const seen: [string, string][] = [], next = readEvents((name, data) => seen.push([name, data]))
    chunks.forEach(next)
    return seen
  }

  test('events can come together or in pieces', () => {
    const text = 'event: state\ndata: {"a":1}\n\nevent: change\ndata: {"b":"สอง"}\n\n'
    const whole = [['state', '{"a":1}'], ['change', '{"b":"สอง"}']]
    expect(read(text)).toEqual(whole)
    expect(read(...text)).toEqual(whole)
  })

  test('pings and half events are not events', () => {
    expect(read(': ping\n\n', 'event: change\ndata: 1\n')).toEqual([])
    expect(read(': ping\n\nevent: change\ndata: 1\n\n')).toEqual([['change', '1']])
  })
})

describe('the live source', () => {
  const STATE: State = { ...EMPTY, limits: [{ kind: 'five_hour', percentUsed: 4 }] }
  const CHANGE: Change = { session: 'a', at: 1, type: 'prompt', text: 'ทดสอบ' }
  const event = (name: string, data: unknown) => new TextEncoder().encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`)

  /** A server that gives one answer after another. A list of parts is a stream that ends after them. */
  function run(answers: (number | Uint8Array[] | 'open')[]) {
    const log: unknown[] = [], waits: number[] = [], keys: unknown[] = []
    const fetcher = vi.fn(async (_: unknown, init: RequestInit) => {
      keys.push(new Headers(init.headers).get('authorization'))
      const answer = answers.shift()
      if (answer === undefined) return new Promise<Response>((_, no) => init.signal!.addEventListener('abort', () => no(new Error('stopped'))))
      if (typeof answer === 'number') return new Response(null, { status: answer })
      if (answer === 'open') throw new TypeError('no server')
      return new Response(new ReadableStream({ start(c) { answer.forEach(p => c.enqueue(p)); c.close() } }))
    })
    const stop = liveSource({ key: 'k', port: 47700, fetch: real(fetcher), wait: async ms => { waits.push(ms) } })({
      load: s => log.push(['load', s.limits.length]), change: c => log.push(['change', c.type]), setLink: (l: Link) => log.push(l), setReach: r => log.push(['reach', r.apps]),
    })
    return { log, waits, keys, fetcher, stop }
  }
  /** The real server: it can prove that it has the key. */
  const real = (rest: unknown) => (async (url: string, init?: RequestInit) => {
    const [path, question] = url.split('?ask=')
    return path === '/api/health' ? Response.json({ app: 'starminal', proof: await proofOf('k', 47700, question!) }) : (rest as typeof fetch)(url, init)
  }) as typeof fetch

  test.each([
    // With another key it says so, because only /starminal:open helps. Any other program may go away again.
    ['a Starminal with another key', { app: 'starminal', proof: 'made up' }, 'locked'], ['another program', { hello: 1 }, 'lost'],
  ])('%s that has the port by now does not get the key', async (_, answer, link) => {
    const asked: [string, string | null][] = [], links: Link[] = []
    const stranger = (async (url: string, init?: RequestInit) => { asked.push([url.split('?')[0]!, new Headers(init?.headers).get('authorization')]); return Response.json(answer) }) as typeof fetch
    liveSource({ key: 'k', port: 47700, fetch: stranger, wait: () => new Promise(() => {}) })({ load: () => {}, change: () => {}, setReach: () => {}, setLink: l => links.push(l) })
    await expect.poll(() => links).toEqual(['connecting', link])
    expect(asked).toEqual([['/api/health', null]])
  })

  test('loads everything, then follows', async () => {
    const { log, keys } = run([[event('state', STATE), event('change', CHANGE)]])
    await expect.poll(() => log.slice(0, 4)).toEqual(['connecting', ['load', 1], 'live', ['change', 'prompt']])
    expect(keys[0]).toBe('Bearer k')
  })

  test('learns which apps can be reached, and asks the server with the key to go to a session', async () => {
    const asked: unknown[] = [], answers = [new Response(new Blob([event('reach', ['terminal'])])), Response.json({ found: 'tabs' }), new Response(null, { status: 404 })]
    let reach: Reach | undefined
    const fetcher = (async (url: string, init: RequestInit) => { asked.push([url, init.method, new Headers(init.headers).get('authorization'), init.body]); return answers.shift() ?? Promise.reject(new Error('no server')) }) as typeof fetch
    liveSource({ key: 'k', port: 47700, fetch: real(fetcher), wait: () => new Promise(() => {}) })({ load: () => {}, setLink: () => {}, change: () => {}, setReach: r => { reach = r } })
    await expect.poll(() => reach?.apps).toEqual(['terminal'])
    expect(await reach!.go('a')).toBe('tabs')
    expect(asked[1]).toEqual(['/api/goto', 'POST', 'Bearer k', '{"session":"a"}'])
    expect([await reach!.go('a'), await reach!.go('a')]).toEqual(['lost', 'lost'])
  })

  test('letters that are cut in the middle come out whole', async () => {
    const bytes = event('change', CHANGE), cut = bytes.indexOf(0xe0) + 1, texts: string[] = []
    const stream = new Response(new ReadableStream({ start(c) { c.enqueue(bytes.slice(0, cut)); c.enqueue(bytes.slice(cut)); c.close() } }))
    let calls = 0
    liveSource({ key: 'k', port: 47700, wait: () => new Promise(() => {}), fetch: real(async () => { calls++; return stream }) })({ load: () => {}, setLink: () => {}, setReach: () => {}, change: c => { if (c.type === 'prompt') texts.push(c.text) } })
    await expect.poll(() => texts).toEqual(['ทดสอบ'])
    expect(calls).toBe(1)
  })

  test('tries again more and more slowly, and starts over once it works', async () => {
    const { log, waits } = run(['open', 'open', 500, 'open', 'open', 'open', [event('state', STATE)], 'open'])
    await expect.poll(() => waits).toEqual([1000, 2000, 4000, 8000, 10_000, 10_000, 1000, 2000])
    expect(log.filter(l => l === 'lost' || l === 'live')).toEqual(['lost', 'lost', 'lost', 'lost', 'lost', 'lost', 'live', 'lost', 'lost'])
  })

  test('a wrong key locks the page and does not try again', async () => {
    const { log, fetcher } = run([401])
    await expect.poll(() => log).toEqual(['connecting', 'locked'])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  test('stops for good when asked', async () => {
    const { log, fetcher, stop } = run([])
    stop()
    await expect.poll(() => fetcher.mock.calls.length).toBe(1)
    await new Promise(done => setTimeout(done, 50))
    expect(log).toEqual(['connecting'])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

describe('where the page gets its data', () => {
  const KEY = 'k'.repeat(43), PASS = 'p'.repeat(43)
  test.each([
    ['made-up sessions without a server', { isLive: false, hash: '', saved: KEY }, { kind: 'sample' }],
    ['the server with the pass from the address', { isLive: true, hash: `#pass=${PASS}`, saved: null }, { kind: 'pass', pass: PASS, saved: null }],
    ['the saved key in case the pass is used up', { isLive: true, hash: `#pass=${PASS}`, saved: KEY }, { kind: 'pass', pass: PASS, saved: KEY }],
    ['the server with the saved key', { isLive: true, hash: '', saved: KEY }, { kind: 'live', key: KEY }],
    ['nothing without a key', { isLive: true, hash: '', saved: null }, { kind: 'locked' }],
    ['nothing with a broken pass or key', { isLive: true, hash: '#pass=<b>', saved: '<b>' }, { kind: 'locked' }],
    ['nothing with a key in the address, where others could see it', { isLive: true, hash: `#key=${KEY}`, saved: null }, { kind: 'locked' }],
  ])('%s', (_, page, result) => expect(pickSource(page)).toEqual(result))
})
