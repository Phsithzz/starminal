import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, type Points, ShaderMaterial } from 'three'
import { SPARK, SPARK_VERTEX } from './glsl'
import { GLOW, type Live, useDispose, useStage } from './stage'

const COUNT = 420

/** A ring of sparks around a universe that waits for the user. `strength` fades it in and out. */
export function Sparks({ live, strength, hidden }: { live: Live; strength: { value: number }; hidden: boolean }) {
  const { clock } = useStage()
  const ring = useRef<Points>(null!)
  const shape = useDispose(useMemo(() => {
    const seeds = Float32Array.from({ length: COUNT * 3 }, (_, i) => (i % 3 ? Math.random() : Math.random() * 2 * Math.PI))
    return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3)).setAttribute('k', new BufferAttribute(seeds, 3))
  }, []))
  const size = useRef({ value: 1 }).current
  const material = useDispose(useMemo(() => new ShaderMaterial({ vertexShader: SPARK_VERTEX, fragmentShader: SPARK, uniforms: { t: clock.time, px: size }, ...GLOW }), [clock, size]))

  useFrame(({ camera, gl }) => {
    ring.current.visible = strength.value > 0.05 && !hidden
    if (!ring.current.visible) return
    const outside = live.bubble * 1.06, inside = live.planet * 1.42
    const radius = outside + (inside - outside) * live.zoom
    ring.current.quaternion.copy(camera.quaternion)
    ring.current.scale.setScalar(radius)
    size.value = gl.domElement.height * radius * 0.9 * live.scale
  })

  return (
    <points ref={ring} geometry={shape} material={material} frustumCulled={false} raycast={() => null}>
      <mesh raycast={() => null}><torusGeometry args={[1, 0.009, 6, 120]} /><meshBasicMaterial color="#ffb347" {...GLOW} /></mesh>
    </points>
  )
}
