import type { Session } from '@starminal/shared'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BackSide, Color, type Group, IcosahedronGeometry, type Mesh, Vector3 } from 'three'
import { onBeat } from '../../lib/beat'
import { shortTarget } from '../../lib/format'
import { TEXT, type Lang } from '../../lib/i18n'
import { lookOf } from '../../lib/look'
import { nameOf, type LayoutMode } from '../../lib/sessions'
import { Atom } from './Atom'
import { Disc } from './Disc'
import { Flare } from './Flare'
import { GLASS, INSIDE, planet } from './glsl'
import { Helper } from './Helper'
import { Label } from './Label'
import { type Spot, sizeOf } from './layout'
import { Sparks } from './Sparks'
import { GLOW, type Live, useShader, useStage, zoomed } from './stage'
import { Town } from './Town'

const SPHERE = new IcosahedronGeometry(1, 14)
const FILES_SHOWN = 5

type Props = {
  session: Session; spot: Spot; layout: LayoutMode; tall: boolean; oneLine: boolean; lang: Lang; dim: boolean
  /** `out`: all universes are shown. `in`: the user is inside this one. `gone`: inside another one. */
  view: 'out' | 'in' | 'gone'
  file: string | null
  onPick(): void; onFile(path: string): void
}

/** One session: a glass bubble with its own planet, town, helpers and files. */
export function Universe({ session: s, spot, layout, tall, oneLine, lang, dim, view, file, onPick, onFile }: Props) {
  const stage = useStage()
  const text = TEXT[lang]
  const look = useMemo(() => lookOf(s.id), [s.id])
  const busy = s.status === 'working', waiting = s.status === 'waiting'
  const bubble = sizeOf(s) * (tall ? 0.86 : 1), r = bubble * 0.44

  const goal = useMemo(() => new Vector3(...spot.pos), [spot])
  const live = useRef<Live>(null!)
  live.current ??= { home: goal.clone(), planet: r, bubble, scale: 0, zoom: 0, slots: new Map() }
  const me = live.current
  me.planet = r
  me.bubble = bubble
  const size = useRef({ shown: 0, layout: spot.scale }).current
  useEffect(() => { stage.live.set(s.id, me); return () => void stage.live.delete(s.id) }, [stage, s.id, me])

  // A file keeps its place around the planet, even when newer files push others out.
  const files = s.files.slice(0, FILES_SHOWN)
  for (const f of files.toReversed()) if (!me.slots.has(f.path)) me.slots.set(f.path, me.slots.size)

  const paint = () => ({ a: { value: new Color(look.a) }, g: { value: new Color(look.glow) }, sd: { value: look.seed * 0.7 + 2 } })
  const inside = useShader(INSIDE, paint, { side: BackSide })
  const surface = useShader(planet(look.kind), () => ({ ...paint(), b: { value: new Color(look.b) }, c: { value: new Color(look.c) } }))
  const glass = useShader(GLASS, () => ({ ...paint(), fl: { value: new Color('#ffffff') }, fa: { value: 0 }, wt: { value: 0 }, fade: { value: 1 } }), GLOW)
  const plate = useRef({ value: 0 }).current

  useEffect(() => onBeat(beat => {
    if (beat.session !== s.id || beat.kind !== 'test') return
    glass.uniforms.fl.value.set(beat.ok ? '#2fe05a' : '#ff3030')
    glass.uniforms.fa.value = 1
  }), [s.id, glass])

  const group = useRef<Group>(null!), innerBall = useRef<Mesh>(null!), glassBall = useRef<Mesh>(null!), spin = useRef<Group>(null!)
  const label = useRef<Group>(null!), floor = useRef<Group>(null!)

  useFrame(({ camera }) => {
    const { time, dt, move, ease, calm } = stage.clock
    me.zoom += (+(view === 'in') - me.zoom) * ease
    size.shown += ((view === 'gone' ? 0 : view === 'out' && dim ? 0.42 : 1) - size.shown) * (calm ? 1 : 1 - Math.exp(-dt * 5))
    size.layout += (spot.scale - size.layout) * ease
    me.home.lerp(goal, ease)
    me.scale = size.shown * (size.layout + (1 - size.layout) * me.zoom)

    const g = group.current
    g.visible = size.shown > 0.02
    g.scale.setScalar(Math.max(0.001, me.scale))
    g.position.copy(me.home)
    g.position.y += Math.sin(time.value * 0.5 + look.seed) * 0.1 * size.layout * (1 - me.zoom)

    // Zooming in grows the bubble past the camera, so the user ends up inside it.
    const grown = bubble * (1 + me.zoom * 2.8)
    innerBall.current.scale.setScalar(grown * 0.985)
    glassBall.current.scale.setScalar(grown)
    spin.current.rotation.y += move * 0.11
    glass.uniforms.fade.value = 1 - me.zoom * 0.55
    glass.uniforms.wt.value += (+waiting - glass.uniforms.wt.value) * ease
    glass.uniforms.fa.value = Math.max(0, glass.uniforms.fa.value - dt * 0.6)

    label.current.position.copy(g.position)
    if (layout === 'tower') label.current.position.addScaledVector(new Vector3().setFromMatrixColumn(camera.matrixWorld, 0), tall ? 2.2 : 4.1)
    else label.current.position.y -= bubble * 1.04 * size.layout

    const shine = +(layout === 'tower') * (1 - zoomed(stage)) * (dim ? 0.3 : waiting ? 1.9 : 1.45)
    plate.value += (shine - plate.value) * ease
    floor.current.visible = plate.value > 0.01
    floor.current.position.copy(me.home)
    floor.current.position.y -= bubble * size.layout * 0.8
  })

  const doing = busy && s.now ? `${text.verb[s.now.kind]} ${layout === 'tower' ? shortTarget(s.now.target) : ''}` : busy ? text.thinking : text.status[s.status]
  return (
    <>
      <group ref={group}>
        <mesh ref={innerBall} geometry={SPHERE} material={inside.material} raycast={() => null} />
        <mesh ref={glassBall} geometry={SPHERE} material={glass.material} raycast={() => null} />
        {view === 'out' && !dim && (
          <mesh visible={false} scale={bubble} onClick={e => { e.stopPropagation(); if (e.delta <= 6) onPick() }}
            onPointerOver={e => { e.stopPropagation(); stage.hover.id = s.id }} onPointerOut={() => { stage.hover.id = null }}>
            <sphereGeometry args={[1, 20, 14]} />
          </mesh>
        )}
        <group ref={spin} rotation-z={0.3}>
          <mesh geometry={SPHERE} material={surface.material} scale={r} raycast={() => null} />
          <Town look={look} planet={r} lines={s.added + s.removed} />
        </group>
        {/* A click on the planet itself must not count as a click on empty space. */}
        {view === 'in' && !file && <mesh visible={false} scale={r} onClick={e => e.stopPropagation()}><sphereGeometry args={[1, 20, 14]} /></mesh>}
        <Flare color={look.glow} size={r * 3.7} opacity={0.5} />
        <Sparks live={me} strength={glass.uniforms.wt} hidden={view === 'in' && file !== null} />
        <Helper id={s.id} live={me} glow={look.glow} busy={busy} />
        {s.agents.slice(0, 6).map((a, i) => <Moon key={a.id} index={i} live={me} glow={look.glow} glass={glassBall} />)}
        {files.map(f => (
          <Atom key={f.path} file={f} slot={me.slots.get(f.path)!} live={me} glow={look.glow} inside={view === 'in'} opened={file !== null}
            onOpen={file === null ? () => onFile(f.path) : undefined} />
        ))}
      </group>
      <group ref={floor}><Disc colors={['#ffffff', look.glow, look.kind === 1 ? '#a3260c' : look.a]} strength={plate} seed={look.seed} scale={tall ? 2.7 : 4.3} /></group>
      <group ref={label}>
        <Label shown={view === 'out' && !dim} oneLine={oneLine} kind={layout === 'tower' ? 'side' : 'below'} status={s.status} title={nameOf(s)}
          // A phone has no room for notes under the bubbles. The cards below the scene say the same.
          note={tall && layout !== 'tower' ? undefined : doing.trim()} onClick={onPick} />
      </group>
    </>
  )
}

/** A sub-agent: a small bubble that circles the big one. */
function Moon({ index, live, glow, glass }: { index: number; live: Live; glow: string; glass: React.RefObject<Mesh> }) {
  const { clock } = useStage()
  const moon = useRef<Group>(null!), ball = useRef<Mesh>(null!)
  const angle = useRef(index * 2.6 + 0.6)
  useFrame(() => {
    angle.current += clock.move * 0.22
    const a = angle.current, far = live.bubble * (1.32 - live.zoom * 0.35)
    moon.current.position.set(Math.cos(a) * far, Math.sin(a * 1.4) * far * 0.35 + far * 0.25, Math.sin(a) * far)
    ball.current.material = glass.current.material
  })
  return (
    <group ref={moon}>
      <mesh ref={ball} geometry={SPHERE} scale={live.bubble * 0.2} raycast={() => null} /><Flare color={glow} size={live.bubble * 0.5} opacity={0.8} />
    </group>
  )
}
