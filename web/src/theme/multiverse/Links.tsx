import type { Session } from '@starminal/shared'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { CatmullRomCurve3, Color, TubeGeometry, Vector3 } from 'three'
import { lookOf } from '../../lib/look'
import type { LayoutMode } from '../../lib/sessions'
import { TIMELINE } from './glsl'
import { type Arrangement, sizeOf } from './layout'
import { GLOW, useDispose, useShader, useStage, zoomed } from './stage'

type End = { at: Vector3; radius: number; color: string }

/** Timelines from the core to every universe. A fork grows out of the universe it came from. */
export function Links({ sessions, plan, layout, isDim }: { sessions: Session[]; plan: Arrangement; layout: LayoutMode; isDim(s: Session): boolean }) {
  const end = (s: Session): End | undefined => {
    const spot = plan.spots.get(s.id)
    return spot && { at: new Vector3(...spot.pos), radius: sizeOf(s) * spot.scale, color: lookOf(s.id).glow }
  }
  return sessions.map(s => {
    const to = end(s), parent = sessions.find(p => p.id === s.parentId), fork = parent && end(parent)
    if (!to || (layout === 'tower' && !fork)) return null
    const from = fork ?? {
      at: layout === 'rings' ? new Vector3(0, to.at.y, 0) : new Vector3(...plan.coreAt),
      radius: 0.4, color: layout === 'rings' ? '#cfe0ff' : '#ffc56b',
    }
    // A new key draws the timeline again, so it grows after its universe has moved.
    const key = [s.id, layout, ...from.at.toArray(), ...to.at.toArray(), to.radius].join()
    return <Timeline key={key} from={from} to={to} bow={layout === 'tower'} busy={s.status === 'working'} dim={isDim(s)} />
  })
}

const UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0)

function Timeline({ from, to, bow, busy, dim }: { from: End; to: End; bow: boolean; busy: boolean; dim: boolean }) {
  const stage = useStage()
  const grown = useRef(stage.clock.calm ? 1 : -0.7)
  const strands = useMemo(() => strandsOf(from, to, bow), []) // eslint-disable-line -- the key above makes a new one
  strands.forEach(useDispose)
  const { uniforms, material } = useShader(TIMELINE, () => ({
    g: { value: new Color(to.color) }, f0: { value: new Color(from.color) }, tt: { value: 0 }, op: { value: 0 },
  }), GLOW)

  useFrame(() => {
    grown.current = Math.min(1, grown.current + stage.clock.dt * 0.9)
    uniforms.tt.value += stage.clock.move * (busy ? 1 : 0.18)
    uniforms.op.value = (1 - zoomed(stage)) * (dim ? 0.25 : 1) * Math.max(0, grown.current)
  })
  return strands.map((s, i) => <mesh key={i} geometry={s} material={material} />)
}

/** Five thin tubes that leave together, spread in the middle and meet again. */
function strandsOf(from: End, to: End, bow: boolean): TubeGeometry[] {
  const line = to.at.clone().sub(from.at), length = line.length(), ahead = line.clone().normalize()
  const out = bow ? new Vector3(-1, 0, 0.2).normalize() : null
  const start = from.at.clone().addScaledVector(out ?? ahead, from.radius * 0.97)
  const finish = to.at.clone().addScaledVector(out ?? ahead, (out ? 1 : -1) * to.radius * 0.97)
  const side = new Vector3().crossVectors(ahead, Math.abs(ahead.y) > 0.95 ? SIDE : UP).normalize()
  const up = new Vector3().crossVectors(side, ahead)
  return Array.from({ length: 5 }, (_, i) => {
    const angle = (i / 5) * 2 * Math.PI, spread = length * (0.05 + 0.035 * i)
    const at = (part: number, wide: number) => start.clone().lerp(finish, part)
      .addScaledVector(side, Math.cos(angle) * spread * wide).addScaledVector(up, Math.sin(angle) * spread * wide)
      .add(new Vector3(bow ? -3.4 * wide : 0, 0, bow ? 0.6 * wide : 0))
    return new TubeGeometry(new CatmullRomCurve3([start, at(0.25, 0.8), at(0.5, 1), at(0.75, bow ? 0.8 : 0.5), finish]), 48, i ? 0.013 : 0.034, 5)
  })
}
