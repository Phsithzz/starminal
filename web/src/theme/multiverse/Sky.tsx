import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { BackSide, CubeCamera, Mesh, Scene, ShaderMaterial, SphereGeometry, WebGLCubeRenderTarget } from 'three'
import { NOISE, SKY, VERTEX } from './glsl'

/** Paints the sky once into a picture, so its costly shader does not run every frame. */
export function Sky() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const picture = new WebGLCubeRenderTarget(1024)
    const ball = new Mesh(
      new SphereGeometry(10, 48, 32),
      new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: NOISE + SKY, uniforms: { t: { value: 0 } }, side: BackSide }),
    )
    new CubeCamera(0.1, 50, picture).update(gl, new Scene().add(ball))
    ball.geometry.dispose()
    ball.material.dispose()
    scene.background = picture.texture
    return () => { scene.background = null; picture.dispose() }
  }, [gl, scene])
  return null
}
