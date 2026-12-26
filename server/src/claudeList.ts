import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import type { Change, State } from '@starminal/shared'
import type { Hub } from './hub'

const SILENT = 2 * 60_000
const STATUS = { busy: 'working', waiting: 'waiting', idle: 'done' } as const

type Entry = { sessionId: string; cwd: string; status: keyof typeof STATUS; startedAt?: number }

/**
 * Compares what the server believes with the sessions that Claude Code says are open.
 * Events are newer and richer, so the list only decides about sessions that have been silent.
 */
export function compare(state: State, list: unknown, now: number): Change[] {
  if (!Array.isArray(list)) return []
  const open = new Set(list.map(e => e?.sessionId))
  const entries = list.filter(isEntry)

  const seen = entries.flatMap((e): Change[] => {
    const known = state.sessions.find(s => s.id === e.sessionId), status = STATUS[e.status]
    if (known && (known.status === status || !mayDecide(known, now))) return []
    const about = known ? {} : { name: e.cwd.split(/[\\/]+/).filter(Boolean).at(-1) ?? '' }
    return [{ session: e.sessionId, at: now, ...about, type: 'seen', status, ...(typeof e.startedAt === 'number' && { startedAt: e.startedAt }) }]
  })
  const gone = state.sessions
    .filter(s => !open.has(s.id) && s.status !== 'closed' && mayDecide(s, now))
    .map((s): Change => ({ session: s.id, at: now, type: 'end' }))
  return [...seen, ...gone]
}

const mayDecide = (s: State['sessions'][number], now: number) => s.seenOnly || now - s.lastEventAt > SILENT
const isEntry = (e: Partial<Entry> | null): e is Entry => typeof e?.sessionId === 'string' && typeof e.cwd === 'string' && typeof e.status === 'string' && Object.hasOwn(STATUS, e.status)

/** Compares at the start, and then again and again while somebody looks at the page. */
export function watchClaude(hub: Hub, { list, isNeeded, everyMs = 60_000 }: { list(): Promise<unknown>; isNeeded(): boolean; everyMs?: number }): () => void {
  let checkedAt = 0
  const check = async () => {
    checkedAt = Date.now()
    // Without the command, or with an answer nobody can read, the events alone have to do.
    const found = await list().catch(() => null)
    hub.push(compare(hub.state(), found, Date.now()))
  }
  void check()
  // Looks often whether a page is open, so a page that opens after a long time is soon right.
  const timer = setInterval(() => { if (isNeeded() && Date.now() - checkedAt >= everyMs) void check() }, 5000)
  return () => clearInterval(timer)
}

export function askClaude(): Promise<unknown> {
  return new Promise((done, fail) => {
    // On Windows the command can be a script, which only a shell can start.
    const isWindows = process.platform === 'win32'
    execFile('claude', ['agents', '--json'], { cwd: homedir(), shell: isWindows, windowsHide: true, timeout: 15_000, maxBuffer: 4 * 1024 * 1024 },
      (error, text) => { if (error) return fail(error); try { done(JSON.parse(text)) } catch (e) { fail(e) } })
  })
}
