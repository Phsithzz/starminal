import type { Session } from '@starminal/shared'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three'
import type { LayoutMode } from '../../lib/sessions'
import { TALK_FOR, talksOf } from '../../lib/talks'
import { TALK } from './glsl'
import { type Arrangement, sizeOf } from './layout'
import { GLOW, useDispose, useShader, useStage, zoomed } from './stage'

type End = { at: Vector3; radius: number }

/** The yellow of the boxes that hold words on the page. */
const WORDS = '#ffdf6b'

/** Seconds a message needs from one universe to the other. */
const FLIGHT = 1.8
/** An older message was there before the page opened, so it does not fly any more. */
const FRESH = 5000

/** A line of light between two universes whose sessions write to each other. It fades when they stop. */
export function Talks({ sessions, plan, layout, isDim }: { sessions: Session[]; plan: Arrangement; layout: LayoutMode; isDim(s: Session): boolean }) {
  return talksOf(sessions, Date.now()).map(talk => {
    const [a, b] = [talk.from, talk.to].map(id => sessions.find(s => s.id === id)!) as [Session, Session]
    const end = (s: Session): End => {
      const spot = plan.spots.get(s.id)!
      return { at: new Vector3(...spot.pos), radius: sizeOf(s) * spot.scale }
    }
    const from = end(a), to = end(b)
    // The core is so bright that it would swallow a line in front of it, so the arc bends away from it.
    const away = from.at.clone().lerp(to.at, 0.5).sub(new Vector3(...plan.coreAt)).setZ(0)
    const bend = layout === 'tower' ? SIDE : layout === 'rings' || away.length() < 0.1 ? UP : away.normalize()
    // A new key draws the line again after its universes have moved.
    const key = [a.id, b.id, layout, ...from.at.toArray(), ...to.at.toArray(), from.radius, to.radius].join()
    return <Line key={key} from={from} to={to} bend={bend} there={talk.there} back={talk.back} dim={isDim(a) || isDim(b)} />
  })
}

const UP = new Vector3(0, 1, 0), SIDE = new Vector3(-1, 0, 0)

function Line({ from, to, bend, there, back, dim }: { from: End; to: End; bend: Vector3; there: number; back: number; dim: boolean }) {
  const stage = useStage()
  const { tube, halo, length } = useMemo(() => tubesOf(from, to, bend), []) // eslint-disable-line -- the key above makes a new one
  useDispose(tube)
  useDispose(halo)
  const { uniforms, material } = useShader(TALK, () => ({
    c: { value: new Color(WORDS) }, soft: { value: 0 }, op: { value: 0 }, many: { value: Math.max(3, Math.round(length / 0.6)) }, run: { value: 0 }, fly: { value: -1 }, back: { value: 0 },
  }), GLOW)
  // Both share their values, so the glow moves with the line.
  const glow = useShader(TALK, () => ({ ...uniforms, soft: { value: 1 } }), GLOW)
  const last = useRef(0), grown = useRef(stage.clock.calm ? 1 : -0.7)

  useFrame(() => {
    const { calm, dt, move } = stage.clock, newest = Math.max(there, back), age = Date.now() - newest
    if (newest !== last.current) {
      last.current = newest
      uniforms.back.value = +(back > there)
      uniforms.fly.value = calm || age > FRESH ? -1 : 0
    }
    if (uniforms.fly.value >= 0) uniforms.fly.value = uniforms.fly.value > 2 ? -1 : uniforms.fly.value + move / FLIGHT
    uniforms.run.value += move * 0.6
    grown.current = Math.min(1, grown.current + dt * 0.9)
    uniforms.op.value = (1 - zoomed(stage)) * (dim ? 0.25 : 1) * Math.max(0, grown.current) * Math.max(0, 1 - age / TALK_FOR)
  })
  return (
    <>
      <mesh geometry={tube} material={material} raycast={() => null} />
      <mesh geometry={halo} material={glow.material} raycast={() => null} />
    </>
  )
}

/** An arc a little toward the viewer, so nothing between the two hides it. In the tower it goes around at the side. */
function tubesOf(from: End, to: End, bend: Vector3): { tube: TubeGeometry; halo: TubeGeometry; length: number } {
  const far = from.at.distanceTo(to.at), wide = bend === SIDE ? 3.4 : 1.6
  const middle = from.at.clone().lerp(to.at, 0.5).addScaledVector(bend, wide + far * 0.45).add(new Vector3(0, 0, 1 + far * 0.2))
  const edge = (e: End) => e.at.clone().add(middle.clone().sub(e.at).setLength(e.radius * 0.97))
  const curve = new QuadraticBezierCurve3(edge(from), middle, edge(to))
  return { tube: new TubeGeometry(curve, 64, 0.06, 8), halo: new TubeGeometry(curve, 64, 0.3, 12), length: curve.getLength() }
}
