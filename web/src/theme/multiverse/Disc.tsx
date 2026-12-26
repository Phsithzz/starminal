import { useMemo } from 'react'
import { Color, DoubleSide, RingGeometry } from 'three'
import { DISC } from './glsl'
import { GLOW, useDispose, useShader } from './stage'

type Props = { colors: [string, string, string]; strength: { value: number }; seed: number; scale: number; y?: number }

/** A flat whirl of light. `strength` can be changed every frame. */
export function Disc({ colors, strength, seed, scale, y = 0 }: Props) {
  const shape = useDispose(useMemo(() => new RingGeometry(0.04, 1, 120, 1), []))
  const { material } = useShader(DISC, () => ({
    o: strength, s: { value: seed },
    c1: { value: new Color(colors[0]) }, c2: { value: new Color(colors[1]) }, c3: { value: new Color(colors[2]) },
  }), { ...GLOW, side: DoubleSide })
  return <mesh geometry={shape} material={material} rotation-x={-Math.PI / 2} position-y={y} scale={scale} />
}
