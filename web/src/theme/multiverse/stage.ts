import { createContext, useContext, useEffect, useState } from 'react'
import { AdditiveBlending, type IUniform, type Material, ShaderMaterial, type ShaderMaterialParameters, Vector3 } from 'three'
import { NOISE, VERTEX } from './glsl'

/** What moves every frame. Kept outside React state, because React should not render 60 times a second. */
export type Clock = {
  /** Seconds of motion, shared with every shader. Stands still when the user asked for less motion. */
  time: { value: number }
  dt: number
  /** Like `dt`, but 0 when the user asked for less motion. */
  move: number
  /** How far to go toward a target in this frame, 0 to 1. */
  ease: number
  calm: boolean
}

/** Where a universe is right now, for the camera and the effects. */
export type Live = {
  home: Vector3
  /** Radius of the planet and of the bubble at full size. */
  planet: number
  bubble: number
  scale: number
  /** 0 seen from outside, 1 fully zoomed in. */
  zoom: number
  slots: Map<string, number>
}

export type Stage = { clock: Clock; live: Map<string, Live>; hover: { id: string | null }; labels: React.RefObject<HTMLDivElement> }

export const StageContext = createContext<Stage | null>(null)
export function useStage(): Stage {
  const stage = useContext(StageContext)
  if (!stage) throw new Error('useStage needs a <StageContext>')
  return stage
}

/** The most zoomed-in universe decides how much of the rest fades. */
export const zoomed = (stage: Stage) => Math.max(0, ...[...stage.live.values()].map(l => l.zoom))

export const GLOW = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const

/** The place of a file around its planet. */
export function atomAt(slot: number, planet: number, target: Vector3): Vector3 {
  const angle = slot * 1.257 + 0.5
  return target.set(Math.cos(angle) * planet * 1.62, Math.sin(slot * 2.3) * planet * 0.75, Math.sin(angle) * planet * 1.62)
}

export function useDispose<T extends { dispose(): void }>(thing: T): T {
  useEffect(() => () => thing.dispose(), [thing])
  return thing
}

/** Makes a shader once and gives back its uniforms, to be changed in useFrame. */
export function useShader<U extends Record<string, IUniform>>(fragment: string, uniforms: () => U, options: ShaderMaterialParameters = {}): { uniforms: U; material: Material } {
  const { clock } = useStage()
  const [made] = useState(() => {
    const own = uniforms()
    return { uniforms: own, material: new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: NOISE + fragment, uniforms: { t: clock.time, ...own }, ...options }) }
  })
  useDispose(made.material)
  return made
}
