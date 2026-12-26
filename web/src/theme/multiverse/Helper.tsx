import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { DoubleSide, type Group, type Mesh, type MeshBasicMaterial, Vector3 } from 'three'
import { onBeat } from '../../lib/beat'
import { Flare } from './Flare'
import { GLOW, type Live, useStage } from './stage'

const UP = new Vector3(0, 1, 0)
const beamColor = (kind: string, ok?: boolean) => (kind === 'test' ? (ok ? '#5fe07a' : '#ff6d6d') : kind === 'edit' ? '#ffe2a8' : '#a9e6ff')

/** The AI at work: a light that circles the planet and shines a beam down with every step. */
export function Helper({ id, live, glow, busy }: { id: string; live: Live; glow: string; busy: boolean }) {
  const { clock } = useStage()
  const light = useRef<Group>(null!), beam = useRef<Mesh>(null!), beamPaint = useRef<MeshBasicMaterial>(null!)
  const angle = useRef(live.planet * 9)

  useEffect(() => onBeat(beat => {
    if (beat.session !== id) return
    beamPaint.current.color.set(beamColor(beat.kind, beat.ok))
    beamPaint.current.opacity = 0.7
  }), [id])

  useFrame(() => {
    const r = live.planet, place = light.current.position
    angle.current += clock.move * 0.9
    const a = angle.current
    light.current.visible = busy
    place.set(Math.cos(a) * r * 1.5, Math.sin(a * 1.3) * r * 0.6, Math.sin(a) * r * 1.5)

    const paint = beamPaint.current
    paint.opacity = busy ? Math.max(0, paint.opacity - clock.dt * 0.4) : 0
    beam.current.visible = paint.opacity > 0
    if (!beam.current.visible) return
    const length = place.length() - r * 0.98, down = place.clone().normalize()
    beam.current.quaternion.setFromUnitVectors(UP, down)
    beam.current.position.copy(down).multiplyScalar(r * 0.98 + length / 2)
    beam.current.scale.set(r, length, r)
  })

  return (
    <>
      <group ref={light}>
        <Flare color={glow} size={live.planet * 0.42} opacity={0.9} /><Flare color="#ffffff" size={live.planet * 0.16} opacity={1} />
      </group>
      <mesh ref={beam} raycast={() => null}>
        <coneGeometry args={[0.15, 1, 20, 1, true]} /><meshBasicMaterial ref={beamPaint} opacity={0} side={DoubleSide} {...GLOW} />
      </mesh>
    </>
  )
}
