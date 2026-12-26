import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { watchClaude } from './claudeList'
import { PORT, type Home } from './home'
import { createApp, idOf } from './http'
import { createHub, type Hub } from './hub'
import { readSaved, saveSoon } from './save'
import { takePort } from './single'

const MINUTE = 60_000

type Options = { home: Home; version: string; port?: number; webDir?: string; idleMs?: number; tickMs?: number; list?(): Promise<unknown> }
export type Running = { port: number; hub: Hub; stop(): Promise<void>; stopped: Promise<void> }

/** Starts the server, or gives null when one already runs. */
export async function serve({ home, version, port: wanted = PORT, webDir, idleMs = 30 * MINUTE, tickMs = MINUTE, list }: Options): Promise<Running | null> {
  const server = createServer()
  const port = await takePort(server, { home, port: wanted, version })
  if (port === null) return null

  // Only now is the server before this one gone, with its last words in the file.
  const hub = createHub(readSaved(home.stateFile, Date.now()))
  const saver = saveSoon(home.stateFile, hub.state)
  hub.watch(saver.touch)
  const pages = () => hub.watchers() - 1

  let ended = () => {}
  const stopped = new Promise<void>(done => { ended = done })
  let stopping: Promise<void> | undefined
  const stop = () => stopping ??= new Promise<void>(done => {
    clearInterval(tick)
    stopList?.()
    hub.flush()
    saver.flush()
    server.close(() => { ended(); done() })
    server.closeAllConnections()
  })
  server.on('request', createApp({ hub, token: home.token, version, webDir, onQuit: stop }))
  writeFileSync(home.infoFile, JSON.stringify({ port, pid: process.pid, version, id: idOf(home.token) }))

  let neededAt = Date.now()
  const stopList = list && watchClaude(hub, { list, isNeeded: () => pages() > 0 })
  const tick = setInterval(() => {
    const now = Date.now()
    hub.prune(now)
    const lastEvents = hub.state().sessions.filter(s => s.status !== 'closed').map(s => s.lastEventAt)
    neededAt = pages() > 0 ? now : Math.max(neededAt, ...lastEvents)
    if (now - neededAt >= idleMs) void stop()
  }, tickMs)

  return { port, hub, stop, stopped }
}
