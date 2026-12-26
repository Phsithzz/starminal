import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, ConeGeometry, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import type { Look } from '../../lib/look'
import { useDispose, useStage } from './stage'

const MAX = 260
const UP = new Vector3(0, 1, 0)
const PAINT: Record<Look['kind'], [color: string, light: string]> = {
  0: ['#fff4d8', '#ffb95e'], 1: ['#ffb27a', '#ff5a12'], 2: ['#fff4d8', '#ffb95e'], 3: ['#9fe9ff', '#19a9ff'], 4: ['#fff4d8', '#ffb95e'], 5: ['#ffb0ee', '#c22fa6'],
}

/** Buildings on the planet. More changed lines, more buildings. */
export function Town({ look, planet, lines }: { look: Look; planet: number; lines: number }) {
  const { clock } = useStage()
  const mesh = useRef<InstancedMesh>(null!)
  const shape = useDispose(useMemo(() => {
    const pointed = look.kind === 1 || look.kind === 2 || look.kind === 5
    return (pointed ? new ConeGeometry(0.6, 1, 5) : new BoxGeometry(1, 1, 1)).translate(0, 0.5, 0)
  }, [look.kind]))
  const lots = useMemo(() => lotsOf(look.seed), [look.seed])
  const wanted = Math.min(MAX, Math.round(12 + lines / 5.5))
  const town = useRef({ built: 0, growing: [] as { lot: number; age: number }[] }).current

  const build = (lot: number, age: number) => {
    const { up, turn, wide, high } = lots[lot]!, rise = Math.max(0.001, 1 - (1 - age) ** 3)
    mesh.current.setMatrixAt(lot, new Matrix4().compose(up.clone().multiplyScalar(planet * 0.985), turn, new Vector3(wide, high * rise, wide).multiplyScalar(planet)))
    mesh.current.instanceMatrix.needsUpdate = true
  }

  useEffect(() => {
    const first = town.built === 0
    for (let lot = first ? 0 : town.built; lot < wanted; lot++) {
      if (!first) town.growing.push({ lot, age: 0 })
      build(lot, first ? 1 : 0)
    }
    town.built = Math.max(town.built, wanted)
    mesh.current.count = town.built
  }, [wanted])
  // The planet got bigger, so every building has to move out with it.
  useEffect(() => { for (let lot = 0; lot < town.built; lot++) build(lot, 1) }, [planet])

  useFrame(() => {
    if (!town.growing.length) return
    for (const g of town.growing) build(g.lot, (g.age = Math.min(1, g.age + clock.dt * 1.2)))
    town.growing = town.growing.filter(g => g.age < 1)
  })

  return (
    <instancedMesh ref={mesh} args={[shape, undefined, MAX]} frustumCulled={false} raycast={() => null}>
      <meshStandardMaterial color={PAINT[look.kind][0]} emissive={PAINT[look.kind][1]} emissiveIntensity={0.55} roughness={0.5} flatShading />
    </instancedMesh>
  )
}

/** Where buildings may stand. Most gather in a few towns. The same seed always gives the same map. */
function lotsOf(seed: number) {
  let state = seed * 7919 + 11
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  return Array.from({ length: MAX }, (_, i) => {
    const up = new Vector3(random() - 0.5, (random() - 0.5) * 0.8, random() - 0.5).normalize()
    if (i % 4) up.lerp(new Vector3(Math.sin((i % 7) * 1.9), 0.35 * Math.cos((i % 5) * 2.3), Math.cos((i % 7) * 1.9)), 0.62).normalize()
    return { up, turn: new Quaternion().setFromUnitVectors(UP, up), wide: 0.028 + random() * 0.03, high: 0.05 + random() * 0.17 }
  })
}
