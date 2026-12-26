/** The world of a session. The same id always gives the same world, so a resumed session looks like itself. */
export type Look = { kind: 0 | 1 | 2 | 3 | 4 | 5; a: string; b: string; c: string; glow: string; card: string; seed: number }

type Paint = Omit<Look, 'kind' | 'seed'>
/** Six kinds of world: living, lava, ice, machine, desert, crystal. Each comes in three paints. */
const WORLDS: [Paint, Paint, Paint][] = [
  [
    { a: '#1f6fd0', b: '#3f9a4a', c: '#c9b27a', glow: '#63b9ff', card: '#1f6fd0' },
    { a: '#157a86', b: '#7a9a35', c: '#d9c27e', glow: '#5fe3d6', card: '#157a86' },
    { a: '#2b4fb8', b: '#2f8f6c', c: '#b7c08a', glow: '#8aa6ff', card: '#2b4fb8' },
  ],
  [
    { a: '#1c0f12', b: '#4a1f1c', c: '#ff7a1c', glow: '#ff6a2a', card: '#7a2a14' },
    { a: '#1a0f16', b: '#471a2c', c: '#ff4d3d', glow: '#ff5147', card: '#7a1c22' },
    { a: '#1c140c', b: '#4a3315', c: '#ffb31c', glow: '#ffa22a', card: '#7a4a10' },
  ],
  [
    { a: '#3a86c9', b: '#a9d8f2', c: '#ffffff', glow: '#a8e6ff', card: '#2b6590' },
    { a: '#5f6fc9', b: '#bfc6f5', c: '#ffffff', glow: '#c3c9ff', card: '#48539a' },
    { a: '#2f9a96', b: '#a5ebe0', c: '#ffffff', glow: '#9ff5e6', card: '#237370' },
  ],
  [
    { a: '#0b1233', b: '#19d3ff', c: '#ff4fb4', glow: '#38c6ff', card: '#173a78' },
    { a: '#0c1f1c', b: '#2dff9a', c: '#ffe14f', glow: '#3dffa8', card: '#125c46' },
    { a: '#1a0b33', b: '#a56bff', c: '#4ff0ff', glow: '#a87bff', card: '#43207c' },
  ],
  [
    { a: '#7a2b52', b: '#e79a63', c: '#fff0cf', glow: '#ff8fa0', card: '#7a2b52' },
    { a: '#7a4a24', b: '#e8c36a', c: '#fff6d8', glow: '#ffd27a', card: '#7a4a24' },
    { a: '#56306f', b: '#d98ab0', c: '#ffe6f2', glow: '#f09ad0', card: '#56306f' },
  ],
  [
    { a: '#3b1d73', b: '#1f8f78', c: '#ff7be0', glow: '#c77bff', card: '#3b1d73' },
    { a: '#1d2f73', b: '#7a2f8f', c: '#7be0ff', glow: '#7ba8ff', card: '#1d2f73' },
    { a: '#5e1d5a', b: '#2f5f9a', c: '#ffb07b', glow: '#ff7bc4', card: '#5e1d5a' },
  ],
]

export function lookOf(id: string): Look {
  let hash = 2166136261
  for (const char of id) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619)
  hash = (hash ^ (hash >>> 15)) >>> 0
  const kind = (hash % 6) as Look['kind']
  return { kind, ...WORLDS[kind]![(hash >>> 8) % 3]!, seed: (hash >>> 12) % 97 }
}
