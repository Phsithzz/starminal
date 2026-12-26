import type { StepKind } from '@starminal/shared'

export type Beat = { session: string; kind: StepKind; ok?: boolean }
type Listener = (beat: Beat) => void

const listeners = new Set<Listener>()
export const sendBeat = (beat: Beat) => listeners.forEach(fn => fn(beat))
export function onBeat(fn: Listener): () => void {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
