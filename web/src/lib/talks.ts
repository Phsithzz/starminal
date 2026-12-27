import type { Session } from '@starminal/shared'

/** How long two sessions stay connected after their last message. */
export const TALK_FOR = 10 * 60_000

/** Two sessions that wrote to each other. `there` and `back` are the times of the newest message each way, or 0. */
export type Talk = { from: string; to: string; there: number; back: number }

export function talksOf(sessions: Session[], now: number): Talk[] {
  const talks = new Map<string, Talk>(), known = new Set(sessions.map(s => s.id))
  for (const { id, heard = [] } of sessions) for (const h of heard) {
    if (!known.has(h.from) || now - h.at >= TALK_FOR) continue
    const [from, to] = [h.from, id].sort() as [string, string]
    const talk = talks.get(`${from} ${to}`) ?? { from, to, there: 0, back: 0 }
    talks.set(`${from} ${to}`, { ...talk, [h.from === from ? 'there' : 'back']: h.at })
  }
  return [...talks.values()].sort((a, b) => (a.from + a.to < b.from + b.to ? -1 : 1))
}
