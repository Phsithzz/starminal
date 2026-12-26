import type { Session, Status } from '@starminal/shared'
import type { LayoutMode } from '../../lib/sessions'

export type Vec = [number, number, number]
export type Item = { id: string; status: Status; size: number; order: number }
export type Spot = { pos: Vec; scale: number }
export type Arrangement = {
  spots: Map<string, Spot>
  /** The middle of everything, and the room it needs with its labels. */
  center: Vec
  width: number
  height: number
  /** Where the glowing core goes. */
  coreAt: Vec
  coreScale: number
}

/** Heights of the three rings: needs you, working, done. */
export const RING_Y = [3.6, -0.35, -4.2] as const
export const ringSize = (tall: boolean) => (tall ? { x: 4.4, z: 3.4 } : { x: 11.4, z: 6.2 })

const TIER: Record<Status, number> = { waiting: 0, working: 1, done: 2, closed: 2 }

/** A universe grows as its session changes more lines, one step for each doubling. */
export function sizeOf(s: Pick<Session, 'added' | 'removed'>): number {
  const step = Math.min(5, Math.floor(Math.log2(1 + (s.added + s.removed) / 20)))
  return Math.round((1.3 + step * 0.2) * 10) / 10
}

/** Puts every universe in its place. It uses no chance, so the same sessions always look the same. */
export function arrange(mode: LayoutMode, items: Item[], tall: boolean): Arrangement {
  const list = items.toSorted((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
  return mode === 'rings' ? rings(list, tall) : mode === 'tower' ? tower(list) : web(list, tall)
}

const CORE: Vec = [0, 0.2, -3]
const CORE_ROOM = 2.6
const LABEL_ROOM = 1.1
/** Below 1, neighbours stand further apart up and down than side by side, because names hang below. */
const FLAT = { wide: 0.55, tall: 0.85 }

/** A loose cloud around the core: a spiral first, then neighbours push each other away until nobody touches. */
function web(items: Item[], tall: boolean): Arrangement {
  const [stretchX, stretchY] = tall ? [0.8, 1] : [1.7, 0.72]
  const spots = items.map((item, i) => {
    const turn = i * 2.39996 + 2.6, far = 3.3 * Math.sqrt(i + 1.2)
    return { item, x: Math.cos(turn) * far * stretchX, y: Math.sin(turn) * far * stretchY, z: ((i * 5) % 4) * 1.4 - 1.6 }
  })
  for (let round = 0; round < 400; round++) {
    let moved = false
    const push = (a: { x: number; y: number }, b: { x: number; y: number } | null, room: number) => {
      const from = b ?? { x: CORE[0], y: CORE[1] }
      const dx = a.x - from.x || 0.01, dy = a.y - from.y || 0.01, gap = Math.hypot(dx, b ? dy * (tall ? FLAT.tall : FLAT.wide) : dy)
      if (gap >= room) return
      const step = ((room - gap) / gap) * (b ? 0.52 : 1.02)
      a.x += dx * step; a.y += dy * step
      if (b) { b.x -= dx * step; b.y -= dy * step }
      moved = true
    }
    spots.forEach((a, i) => {
      push(a, null, CORE_ROOM + a.item.size * 0.5)
      for (const b of spots.slice(i + 1)) push(a, b, a.item.size + b.item.size + LABEL_ROOM)
    })
    if (!moved) break
  }
  const fit = frame(spots.map(s => [s.item, { pos: [s.x, s.y, s.z], scale: 1 }]), CORE, 1)
  // On a phone the buttons cover the top and the hint covers the bottom.
  return tall ? { ...fit, height: fit.height * 1.16 } : fit
}

function rings(items: Item[], tall: boolean): Arrangement {
  const ring = ringSize(tall)
  const spots = RING_Y.flatMap((y, tier) => {
    const list = items.filter(i => TIER[i.status] === tier), n = list.length
    const step = Math.min(tall ? 2.4 : 5.4, (ring.x * 1.8) / Math.max(1, n - 1))
    // A narrow screen has no room for one long row, so every other bubble moves up.
    const zigzag = tall && n > 2
    const radius = zigzag ? Math.min(0.9, step * 0.92) : step * 0.44
    return list.map((item, i): [Item, Spot] => {
      const x = (i - (n - 1) / 2) * step
      const z = ring.z * Math.sqrt(1 - Math.min(1, x / ring.x) ** 2)
      return [item, { pos: [x, y + (zigzag ? (i % 2 ? 1.05 : -0.85) : 0), z], scale: Math.min(tall ? 0.4 : 0.52, radius / item.size) }]
    })
  })
  const fit = frame(spots, [0, tall ? 8.4 : 7, -9], tall ? 1.5 : 2.6)
  return { ...fit, center: [0, tall ? 0.4 : -0.45, 0], width: tall ? 14.2 : 32.5, height: tall ? 18.2 : 18.5 }
}

const towerGap = (n: number) => Math.max(1.3, Math.min(2.35, 18 / Math.max(1, n)))

/** Pixels between two names in the tower. When they are close, a name and its note share one line. */
export function towerRow(plan: Arrangement, n: number, high: number): { row: number; oneLine: boolean } {
  const row = (towerGap(n) * high) / plan.height
  return { row, oneLine: row < 48 }
}

function tower(items: Item[]): Arrangement {
  const list = items.toSorted((a, b) => TIER[a.status] - TIER[b.status]), n = list.length
  const gap = towerGap(n)
  const spots = list.map((item, i): [Item, Spot] => [item, { pos: [0, ((n - 1) / 2 - i) * gap, 0], scale: (gap * 0.42) / item.size }])
  const span = Math.max(1, n) * gap
  return { ...frame(spots, [0, span / 2 + 0.75, 0], 0.36), center: [0, 0.62, 0], width: 12.5, height: span + 4.4 }
}

/** Measures the bubbles and leaves room around them for labels and the glow. */
function frame(spots: [Item, Spot][], coreAt: Vec, coreScale: number): Arrangement {
  const edge = (axis: 0 | 1, side: 1 | -1) =>
    Math.max(axis === 0 ? 4 : 3, ...spots.map(([item, s]) => side * s.pos[axis] + item.size * s.scale)) * side
  const [right, left, top, bottom] = [edge(0, 1), edge(0, -1), edge(1, 1), edge(1, -1) - 2 * LABEL_ROOM]
  return {
    spots: new Map(spots.map(([item, s]) => [item.id, s])),
    center: [(right + left) / 2, (top + bottom) / 2, 0],
    width: right - left + 4.5, height: top - bottom + 3.5,
    coreAt, coreScale,
  }
}

const FILES_SHOWN = 5

/** The newest files and the open one. Each keeps its place around the planet, and a new one takes a place that is free. */
export function filesAround<F extends { path: string }>(places: Map<string, number>, files: F[], open: string | null): F[] {
  const shown = files.filter((f, i) => i < FILES_SHOWN || f.path === open)
  for (const path of [...places.keys()]) if (!shown.some(f => f.path === path)) places.delete(path)
  for (const { path } of shown.toReversed()) {
    if (places.has(path)) continue
    const taken = new Set(places.values())
    let place = 0
    while (taken.has(place)) place++
    places.set(path, place)
  }
  return shown
}
