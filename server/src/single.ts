import { readFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { isOurs, newQuestion } from '@starminal/shared'
import type { Home } from './home'

const PORTS_TO_TRY = 10
/** Windows may keep a whole block of ports for itself. The next ones to try are far away from it. */
const FAR = 20_000
const TRIES = 200
const ANSWER_WITHIN = 1500

type Found = { version: string } | 'free' | 'other'

/** Makes sure that only one server runs for this person. Gives the port, or null when another one already does the work. */
export async function takePort(server: Server, { home, port, version }: { home: Home; port: number; version: string }): Promise<number | null> {
  // The one before may run on another port, because this one was in use then.
  const noted = readNote(home)
  if (noted !== undefined && noted !== port) {
    const found = await look(noted, home)
    if (typeof found === 'object') {
      if (!isOlder(found.version, version)) return null
      await askToQuit(noted, home)
    }
  }
  const near = Array.from({ length: PORTS_TO_TRY }, (_, i) => port + i)
  for (const p of [...near, ...near.map(n => n - FAR).filter(n => n > 1023)]) {
    for (let i = 0; i < TRIES; i++) {
      const result = await listen(server, p)
      if (result === 'ok') return p
      if (result === 'refused') break
      const found = await look(p, home)
      if (found === 'other') break
      if (typeof found === 'object') {
        if (!isOlder(found.version, version)) return null
        await askToQuit(p, home)
      }
      await sleep(50)
    }
  }
  return null
}

/** The port in the note of the last server, which may be gone by now. */
export function readNote(home: Home): number | undefined {
  try {
    const { port } = JSON.parse(readFileSync(home.infoFile, 'utf8'))
    return Number.isInteger(port) && port > 0 && port < 65536 ? port : undefined
  } catch {
    return undefined
  }
}

/** Who answers on a port: nobody, this person's Starminal, or something that is not ours to touch. */
export async function look(port: number, home: Home): Promise<Found> {
  for (let i = 0; i < 3; i++) {
    const question = newQuestion()
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health?ask=${question}`, { signal: AbortSignal.timeout(ANSWER_WITHIN) })
      const health = await res.json().catch(() => null) as { version?: string } | null
      return await isOurs(health, home.token, port, question) ? { version: String(health!.version) } : 'other'
    } catch (error) {
      if (codeOf(error) === 'ECONNREFUSED') return 'free'
      // Busy or just closing. Ask again before calling it a stranger.
    }
  }
  return 'other'
}

export function isOlder(a: string, b: string): boolean {
  const [x, y] = [a, b].map(v => v.split('.').map(n => parseInt(n, 10) || 0))
  for (let i = 0; i < 3; i++) if ((x![i] ?? 0) !== (y![i] ?? 0)) return (x![i] ?? 0) < (y![i] ?? 0)
  return false
}

const askToQuit = (port: number, home: Home) =>
  fetch(`http://127.0.0.1:${port}/api/quit`, { method: 'POST', headers: { Authorization: `Bearer ${home.token}` }, signal: AbortSignal.timeout(ANSWER_WITHIN) }).catch(() => {})

function listen(server: Server, port: number): Promise<'ok' | 'busy' | 'refused'> {
  return new Promise(done => {
    const onError = (error: NodeJS.ErrnoException) => { server.off('listening', onListening); done(error.code === 'EADDRINUSE' ? 'busy' : 'refused') }
    const onListening = () => { server.off('error', onError); done('ok') }
    server.once('error', onError).once('listening', onListening).listen(port, '127.0.0.1')
  })
}

const codeOf = (error: unknown) => (error as { cause?: { code?: string } }).cause?.code
const sleep = (ms: number) => new Promise(done => setTimeout(done, ms))
