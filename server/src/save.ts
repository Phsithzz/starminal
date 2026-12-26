import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { EMPTY, expire } from '@starminal/shared'
import type { Session, State } from '@starminal/shared'

const FORMAT = 1
const BREAK = 2 * 60_000

/** Writes the state to a file, at most once per `everyMs`. */
export function saveSoon(file: string, state: () => State, everyMs = 1000): { touch(): void; flush(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined
  function flush() {
    if (!timer) return
    clearTimeout(timer)
    timer = undefined
    try {
      writeFileSync(file + '.new', JSON.stringify({ v: FORMAT, at: Date.now(), ...state() }), { mode: 0o600 })
      renameSync(file + '.new', file)
    } catch { /* The page still works. Only a restart would forget the sessions. */ }
  }
  return { flush, touch() { timer ??= setTimeout(flush, everyMs) } }
}

/** What the last server knew, or nothing when the file cannot be used. */
export function readSaved(file: string, now: number): State {
  try {
    const { v, at, sessions, limits } = JSON.parse(readFileSync(file, 'utf8'))
    if (v !== FORMAT || !Array.isArray(limits) || !Array.isArray(sessions) || !sessions.every(isSession)) return EMPTY
    // Nobody listened during the break, so work that was running then may be over.
    const trusted = now - at <= BREAK
    return expire({ limits, sessions: trusted ? sessions : sessions.map(rest) }, now)
  } catch {
    return EMPTY
  }
}

const isSession = (s: Partial<Session> | null) => typeof s?.id === 'string' && typeof s.lastEventAt === 'number' && Array.isArray(s.files) && Array.isArray(s.touched) && Array.isArray(s.agents)

function rest(s: Session): Session {
  const { ask: _ask, now: _now, ...known } = s
  return s.status === 'closed' ? s : { ...known, status: 'done', agents: [] }
}
