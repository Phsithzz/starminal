import type { Found } from '@starminal/shared'

const OLD = 2 * 60_000

type List = () => Promise<unknown>
export type Finder = { list: List; goTo(session: string): Promise<Found> }

/**
 * Finds the program of a session in Claude Code's own list and brings its window to the front.
 * The regular look at that list goes through here too, so most clicks need no look of their own.
 */
export function createFinder(ask: List, front: (pid: number) => Promise<Found>, clock: () => number = Date.now): Finder {
  let programs = new Map<string, number>(), at = -Infinity
  const list = async () => {
    const found = await ask()
    programs = new Map((Array.isArray(found) ? found : []).filter(e => Number.isInteger(e?.pid) && e.pid > 0).map(e => [e.sessionId, e.pid]))
    at = clock()
    return found
  }
  return {
    list,
    async goTo(session) {
      if (clock() - at > OLD || !programs.has(session)) await list().catch(() => {})
      const pid = programs.get(session)
      return pid ? front(pid) : 'lost'
    },
  }
}
