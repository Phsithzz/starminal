import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { type DirectionalLight, type PerspectiveCamera, Vector3 } from 'three'
import type { LayoutMode } from '../../lib/sessions'
import type { Arrangement } from './layout'
import { atomAt, useStage } from './stage'

type Props = {
  plan: Arrangement; layout: LayoutMode; tall: boolean; selected: string | null; file: string | null
  /** The element that hears the mouse and fingers, labels included. */
  area: React.RefObject<HTMLDivElement>
  onEnter(hovered: string): void; onUp(): void
}

const TILT: Record<LayoutMode, number> = { web: 1.42, rings: 1.33, tower: 1.27 }
const HALF_VIEW = Math.tan((40 * Math.PI) / 360)
const START = { turn: 0.05, tilt: 1.42, far: 60, x: 0, y: 0 }

/** The camera: flies to what is selected, turns with a drag, and changes level with one zoom gesture. */
export function Rig({ plan, layout, tall, selected, file, area, onEnter, onUp }: Props) {
  const stage = useStage()
  const { width, height } = useThree(s => s.size)
  const sun = useRef<DirectionalLight>(null!)
  const view = useRef({ ...START, at: new Vector3(...plan.center), kick: 0 }).current
  const want = useRef({ ...START }).current
  const aspect = width / Math.max(1, height), wide = width > 560

  /** Distance that shows everything, or just the selected thing. */
  const rest = () => {
    const universe = selected ? stage.live.get(selected) : undefined
    if (!universe) return Math.max(plan.height, plan.width / aspect) / (2 * HALF_VIEW)
    return file ? universe.planet * 1.75 : universe.planet * 8.6 * Math.max(1, (wide ? 1.6 : 0.95) / aspect)
  }

  /** The names stand to the right of the tower, so the tower moves to the left, but not out of the picture. */
  const towerShift = () => {
    if (tall) return width * 0.22
    const discs = (4.3 * height) / (2 * HALF_VIEW * rest())
    return Math.max(0, Math.min(170, width / 2 - discs - 12))
  }

  useEffect(() => { if (!selected) { want.turn = START.turn; want.tilt = TILT[layout] } }, [layout, selected, want])

  const level = (selected ? 1 : 0) + (file ? 1 : 0), lastLevel = useRef(0)
  useEffect(() => {
    if (level !== lastLevel.current && !stage.clock.calm) view.kick = level > lastLevel.current ? 1 : 0.35
    lastLevel.current = level
    if (selected) want.tilt = 1.3
    const universe = selected ? stage.live.get(selected) : undefined, slot = file ? universe?.slots.get(file) : undefined
    if (!universe || slot === undefined) return
    const place = atomAt(slot, universe.planet, new Vector3())
    want.turn = Math.atan2(place.x, place.z) + 0.55
    want.turn -= Math.round((want.turn - view.turn) / (2 * Math.PI)) * 2 * Math.PI
  }, [level, selected, file, stage, view, want])

  // What was under the pointer belongs to the level the user just left.
  useEffect(() => { stage.hover.id = null }, [stage, selected, file])
  useEffect(() => { want.far = rest() }, [selected, file, plan, aspect]) // eslint-disable-line -- rest reads exactly these

  const latest = useRef({ rest, selected, file, onEnter, onUp })
  latest.current = { rest, selected, file, onEnter, onUp }
  useEffect(() => listen(area.current!, {
    turn: (dx, dy) => { want.turn -= dx * 0.005; want.tilt = Math.min(2.2, Math.max(0.6, want.tilt - dy * 0.004)) },
    /** Returns true when the gesture changed the level, so the rest of it is ignored. */
    zoom: factor => {
      const { rest, selected, file, onEnter, onUp } = latest.current, base = rest()
      want.far *= factor
      const ratio = want.far / base
      if (ratio > 1.2) {
        if (selected) { onUp(); return true }
        want.far = base * Math.min(1.45, ratio)
      } else if (ratio < 0.7) {
        if (!file && stage.hover.id) { onEnter(stage.hover.id); return true }
        want.far = base * Math.max(0.62, ratio)
      }
      return false
    },
  }), [area, stage, want])

  const at = useMemo(() => new Vector3(), []), step = useMemo(() => new Vector3(), [])
  useFrame(({ camera }) => {
    const { time, ease, calm } = stage.clock
    const universe = selected ? stage.live.get(selected) : undefined, slot = file ? universe?.slots.get(file) : undefined
    if (universe) {
      at.copy(universe.home)
      if (slot !== undefined) at.add(atomAt(slot, universe.planet, step))
    } else at.set(...plan.center)
    view.at.lerp(at, ease)

    // The picture moves out from under the file panel, and the top of the tower from under the buttons.
    want.x = universe ? (wide ? Math.min(406, width * 0.46) / 2 : 0) : layout === 'tower' ? towerShift() : 0
    want.y = universe && !wide ? height * 0.2 : !universe && (tall || layout === 'tower') ? -24 : 0
    for (const k of ['tilt', 'far', 'x', 'y'] as const) view[k] += (want[k] - view[k]) * ease
    const drift = selected || calm ? 0 : Math.sin(time.value * 0.11) * 0.13
    view.turn += (want.turn + drift - view.turn) * ease
    view.kick *= 1 - ease * 0.8

    const cam = camera as PerspectiveCamera
    cam.fov = 40 + view.kick * 34
    cam.setViewOffset(width, height, view.x, view.y, width, height)
    cam.position.setFromSphericalCoords(view.far, view.tilt, view.turn).add(view.at)
    cam.lookAt(view.at)
    cam.updateMatrixWorld()
    sun.current.position.set(-5, 6, 7).applyQuaternion(cam.quaternion)
  }, -1)

  return <><directionalLight ref={sun} color="#fff4de" intensity={2.1} /><hemisphereLight args={['#cfd6ff', '#3a2350', 1.2]} /></>
}

type Gestures = { turn(dx: number, dy: number): void; zoom(factor: number): boolean }

/** Mouse, touchpad and fingers. A drag turns, a wheel or a pinch zooms. */
function listen(area: HTMLElement, { turn, zoom }: Gestures): () => void {
  const fingers = new Map<number, PointerEvent>()
  let locked = false, last = -Infinity, gap = 0

  // One gesture changes one level. It ends after a short pause of the hand, which only the event's own time tells.
  const pinch = (factor: number, at: number) => {
    if (at - last > 220) locked = false
    last = at
    if (!locked) locked = zoom(factor)
  }
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY) }

  const off = new AbortController(), { signal } = off
  area.addEventListener('wheel', e => {
    e.preventDefault()
    // A pinch on a touchpad comes as a wheel with ctrl and much smaller steps.
    const push = Math.max(-60, Math.min(60, e.deltaY * (e.ctrlKey ? 6 : 1)))
    pinch(Math.exp(push * 0.0016), e.timeStamp)
  }, { passive: false, signal })
  area.addEventListener('pointerdown', e => { fingers.set(e.pointerId, e); if (fingers.size === 2) gap = spread() }, { signal })
  addEventListener('pointermove', e => {
    const last = fingers.get(e.pointerId)
    if (!last) return
    fingers.set(e.pointerId, e)
    if (fingers.size === 1) turn(e.clientX - last.clientX, e.clientY - last.clientY)
    if (fingers.size === 2) { const now = spread(); if (gap && now) pinch(gap / now, e.timeStamp); gap = now }
  }, { signal })
  for (const end of ['pointerup', 'pointercancel'] as const) addEventListener(end, e => fingers.delete(e.pointerId), { signal })
  return () => off.abort()
}
