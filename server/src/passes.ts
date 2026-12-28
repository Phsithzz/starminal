import { randomBytes } from 'node:crypto'

/** Long enough for a browser that starts cold and asks which person it is for. */
const GOOD_FOR = 5 * 60_000

/** A pass stands in the address of the page instead of the key. It works once, so whoever finds the address later has nothing. */
export function createPasses(clock: () => number = Date.now) {
  const open = new Map<unknown, number>()
  return {
    make(): string {
      for (const [pass, end] of open) if (clock() >= end) open.delete(pass)
      const pass = randomBytes(32).toString('base64url')
      open.set(pass, clock() + GOOD_FOR)
      return pass
    },
    use(pass: unknown): boolean {
      const end = open.get(pass)
      open.delete(pass)
      return end !== undefined && clock() < end
    },
  }
}
