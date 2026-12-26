import { expire, reduce } from '@starminal/shared'
import type { Change, State } from '@starminal/shared'

export type Hub = {
  state(): State
  push(changes: Change[]): void
  /** Calls `fn` with every change from now on. Returns a function that stops it. */
  watch(fn: (change: Change) => void): () => void
  watchers(): number
  prune(now: number): void
  /** Uses everything that still waits for older changes. */
  flush(): void
}

/** Holds what is known about every session. It knows nothing about the network, files or any AI tool. */
export function createHub(start: State, { holdMs = 200 } = {}): Hub {
  let state = start
  let held: Change[] = []
  const watching = new Set<(change: Change) => void>()

  // Each change comes from its own small program, so two of them can arrive in the wrong order.
  function release(until: number) {
    const ready = held.filter(c => c.at <= until).sort((a, b) => a.at - b.at)
    held = held.filter(c => c.at > until)
    for (const change of ready) {
      state = reduce(state, change)
      for (const tell of watching) try { tell(change) } catch { /* one lost page must not stop the others */ }
    }
  }

  return {
    state: () => state,
    push(changes) {
      if (!changes.length) return
      held.push(...changes)
      const newest = Math.max(...changes.map(c => c.at))
      setTimeout(() => release(newest), holdMs)
    },
    watch(fn) {
      watching.add(fn)
      return () => { watching.delete(fn) }
    },
    watchers: () => watching.size,
    prune(now) { state = expire(state, now) },
    flush: () => release(Infinity),
  }
}
