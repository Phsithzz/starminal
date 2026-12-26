import type { ThreeElements } from '@react-three/fiber'
import { CanvasTexture } from 'three'
import { GLOW } from './stage'

let dot: CanvasTexture | undefined
function softDot(): CanvasTexture {
  if (dot) return dot
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ink = canvas.getContext('2d')!
  const fade = ink.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [stop, alpha] of [[0, 1], [0.3, 0.42], [0.65, 0.09], [1, 0]] as const) fade.addColorStop(stop, `rgba(255,255,255,${alpha})`)
  ink.fillStyle = fade
  ink.fillRect(0, 0, 128, 128)
  return (dot = new CanvasTexture(canvas))
}

/** A soft ball of light that always faces the camera. */
export function Flare({ color, size, opacity, ...rest }: { color: string; size: number; opacity: number } & ThreeElements['sprite']) {
  return (
    <sprite scale={size} raycast={() => null} {...rest}>
      <spriteMaterial map={softDot()} color={color} opacity={opacity} {...GLOW} />
    </sprite>
  )
}
