import type { FileChange, Line } from '@starminal/shared'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, type Group, IcosahedronGeometry, type InstancedMesh, Matrix4, Vector3 } from 'three'
import { baseName } from '../../lib/format'
import { ballsOf, MAX_BALLS } from './balls'
import { Flare } from './Flare'
import { Label } from './Label'
import { atomAt, GLOW, type Live, useStage } from './stage'

const BALL = new IcosahedronGeometry(1, 2)
const PAINT: Record<Line['sign'], string> = { '+': '#3fe070', '-': '#ff4d52', ' ': '#8f86a8' }

type Props = { file: FileChange; slot: number; live: Live; glow: string; /** The user is inside this universe. */ inside: boolean; opened: boolean; onOpen?: () => void }

/** A file as an atom. Green balls are lines added, red ones are lines removed. */
export function Atom({ file, slot, live, glow, inside, opened, onOpen }: Props) {
  const { clock, hover } = useStage()
  const atom = useRef<Group>(null!), core = useRef<InstancedMesh>(null!), label = useRef<Group>(null!)
  const electrons = useRef<(Group | null)[]>([])
  const place = useMemo(() => atomAt(slot, live.planet, new Vector3()), [slot, live.planet])
  const r = live.planet

  useLayoutEffect(() => {
    const signs = ballsOf(file), count = signs.length, spread = r * 0.036 * Math.cbrt(count)
    signs.forEach((sign, i) => {
      const y = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996, w = Math.sqrt(1 - y * y), d = spread * (i % 3 ? 1 : 0.45)
      core.current.setMatrixAt(i, new Matrix4().makeScale(r * 0.036, r * 0.036, r * 0.036).setPosition(Math.cos(a) * w * d, y * d, Math.sin(a) * w * d))
      core.current.setColorAt(i, new Color(PAINT[sign]))
    })
    core.current.count = count
    core.current.instanceMatrix.needsUpdate = true
    if (core.current.instanceColor) core.current.instanceColor.needsUpdate = true
  }, [file, r])

  useFrame(() => {
    const now = clock.time.value
    atom.current.scale.setScalar(Math.max(0.001, live.zoom ** 3))
    atom.current.rotation.y = now * 0.3 + slot
    label.current.position.set(place.x, place.y - r * 0.36, place.z)
    electrons.current.forEach((e, i) => {
      const a = now * (1.3 + i * 0.35) + i * 2
      e?.position.set(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, 0)
    })
  })

  return (
    <>
      <group ref={atom} position={place}>
        <instancedMesh ref={core} args={[BALL, undefined, MAX_BALLS]} frustumCulled={false} raycast={() => null}>
          <meshStandardMaterial roughness={0.35} emissive="#ffffff" emissiveIntensity={0.06} />
        </instancedMesh>
        {[0, 1, 2].map(i => (
          <group key={i} rotation={[1.2 + i * 0.5, i * 1.05, i * 2.1]}>
            <mesh raycast={() => null}><torusGeometry args={[r * 0.3, r * 0.0028, 6, 80]} /><meshBasicMaterial color="#d9ccff" {...GLOW} opacity={0.6} /></mesh>
            <group ref={e => { electrons.current[i] = e }}><Flare color="#ffffff" size={r * 0.09} opacity={1} /></group>
          </group>
        ))}
        <Flare color={glow} size={r * 0.75} opacity={0.4} />
        {inside && (
          <mesh visible={false} scale={r * 0.33} onClick={e => { e.stopPropagation(); if (e.delta <= 6) onOpen?.() }}
            onPointerOver={() => { hover.id = file.path }} onPointerOut={() => { hover.id = null }}>
            <sphereGeometry args={[1, 12, 8]} />
          </mesh>
        )}
      </group>
      <group ref={label}>
        <Label shown={inside && !opened} late kind="file" title={baseName(file.path)} onClick={onOpen} />
      </group>
    </>
  )
}
