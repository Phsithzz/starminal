import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, DoubleSide, type Group, RingGeometry, type Sprite, Vector3 } from 'three'
import type { LayoutMode } from '../../lib/sessions'
import { Disc } from './Disc'
import { Flare } from './Flare'
import { RING } from './glsl'
import { type Arrangement, RING_Y, ringSize } from './layout'
import { GLOW, useDispose, useShader, useStage, zoomed } from './stage'

const FULL = { value: 1 }, STRONG = { value: 0.95 }, SOFT = { value: 0.75 }

/** The user's own computer: a stack of light in the middle of everything. */
export function Core({ plan, layout, tall }: { plan: Arrangement; layout: LayoutMode; tall: boolean }) {
  const stage = useStage()
  const core = useRef<Group>(null!), pillar = useRef<Sprite>(null!)
  const now = useRef({ at: new Vector3(...plan.coreAt), size: plan.coreScale, rings: 0, tower: 0 }).current
  const goal = useMemo(() => new Vector3(...plan.coreAt), [plan])
  const ringStrength = useRef({ value: 0 }).current

  useFrame(() => {
    const { ease } = stage.clock, away = 1 - zoomed(stage)
    now.at.lerp(goal, ease)
    now.size += (plan.coreScale - now.size) * ease
    now.rings += (+(layout === 'rings') - now.rings) * ease
    now.tower += (+(layout === 'tower') - now.tower) * ease

    core.current.position.copy(now.at)
    core.current.scale.setScalar(Math.max(0.001, away * now.size))
    core.current.visible = away > 0.03
    ringStrength.value = now.rings * away
    const light = (now.tower * 0.5 + now.rings * 0.3) * away
    pillar.current.material.opacity = light
    pillar.current.visible = light > 0.01
    pillar.current.scale.set(1.9 + now.rings, layout === 'rings' ? 17 : (plan.height - 4.4) * 1.5, 1)
  })

  return (
    <>
      <group ref={core} rotation={[0.36, 0, -0.1]}>
        <Disc colors={['#ffedb8', '#ff8c29', '#bf1f5c']} strength={SOFT} seed={3.25} scale={3.9} y={-0.75} />
        <Disc colors={['#ffedb8', '#ff8c29', '#bf1f5c']} strength={STRONG} seed={4} scale={2.9} />
        <Disc colors={['#ffedb8', '#ff8c29', '#bf1f5c']} strength={FULL} seed={4.7} scale={1.9} y={0.7} />
        <Flare color="#ffd58a" size={5.2} opacity={0.95} />
        <Flare color="#ffffff" size={1.5} opacity={1} />
      </group>
      <Flare ref={pillar} color="#cfe0ff" size={1} opacity={0} />
      <Ring y={RING_Y[0]} colors={['#ffd37a', '#ff9a1f']} seed={1} tall={tall} strength={ringStrength} />
      <Ring y={RING_Y[1]} colors={['#8fe6ff', '#2a7dff']} seed={4} tall={tall} strength={ringStrength} />
      <Ring y={RING_Y[2]} colors={['#a5ffc0', '#18a957']} seed={7} tall={tall} strength={ringStrength} />
    </>
  )
}

function Ring({ y, colors, seed, tall, strength }: { y: number; colors: [string, string]; seed: number; tall: boolean; strength: { value: number } }) {
  const shape = useDispose(useMemo(() => new RingGeometry(0.3, 1.16, 160, 1), []))
  const size = ringSize(tall)
  const { material } = useShader(RING, () => ({ o: strength, s: { value: seed }, c1: { value: new Color(colors[0]) }, c2: { value: new Color(colors[1]) } }), { ...GLOW, side: DoubleSide })
  return <group scale={[size.x, 1, size.z]}><mesh geometry={shape} material={material} rotation-x={-Math.PI / 2} position-y={y - 0.95} /></group>
}
