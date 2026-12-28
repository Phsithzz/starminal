import { isOurs, newQuestion, type Found } from '@starminal/shared'
import { readEvents } from './sse'
import type { Receiver, Source } from './types'

const WAITS = [1000, 2000, 4000, 8000, 10_000]

type Options = { key: string; port?: number; fetch?: typeof fetch; wait?(ms: number): Promise<void> }

/** Real sessions from the server on this computer. `EventSource` cannot send the key, so this reads the stream itself. */
export const liveSource = ({ key, port = Number(location.port), fetch: ask = (...a) => fetch(...a), wait = ms => new Promise(done => setTimeout(done, ms)) }: Options): Source => to => {
  const stop = new AbortController()
  const { signal } = stop
  to.setLink('connecting')

  async function go(session: string): Promise<Found> {
    try {
      const res = await ask('/api/goto', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ session }), signal })
      return res.ok ? (await res.json()).found : 'lost'
    } catch {
      return 'lost'
    }
  }

  /** The server may be gone while the page stays open, and another program may have its port by now. That one gets no key. */
  async function meetServer(): Promise<'ours' | 'locked'> {
    const question = newQuestion(), res = await ask(`/api/health?ask=${question}`, { cache: 'no-store', signal }), answer = await res.json()
    if (await isOurs(answer, key, port, question)) return 'ours'
    if (answer?.app === 'starminal') return 'locked'
    throw new Error('another program')
  }

  async function follow() {
    for (let failed = 0; !signal.aborted; failed++) {
      try {
        if (await meetServer() === 'locked') return to.setLink('locked')
        const res = await ask('/api/stream', { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store', signal })
        if (res.status === 401 || res.status === 403) return to.setLink('locked')
        if (!res.ok) throw new Error(`status ${res.status}`)
        await readAll(res, to, go, () => { failed = 0 })
        // The stream only ends when the server stops.
      } catch { /* told below */ }
      if (signal.aborted) return
      to.setLink('lost')
      await wait(WAITS[Math.min(failed, WAITS.length - 1)]!)
    }
  }
  void follow()
  return () => stop.abort()
}

async function readAll(res: Response, to: Receiver, go: (session: string) => Promise<Found>, onLive: () => void) {
  const read = readEvents((name, data) => {
    if (name === 'change') return to.change(JSON.parse(data))
    if (name === 'reach') return to.setReach({ apps: JSON.parse(data), go })
    if (name !== 'state') return
    to.load(JSON.parse(data))
    to.setLink('live')
    onLive()
  })
  const reader = res.body!.getReader(), text = new TextDecoder()
  for (let part = await reader.read(); !part.done; part = await reader.read()) read(text.decode(part.value, { stream: true }))
}
