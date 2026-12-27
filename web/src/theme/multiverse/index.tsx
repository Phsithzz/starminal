import type { Session } from '@starminal/shared'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { matches } from '../../lib/sessions'
import type { ThemeProps } from '../types'
import { Core } from './Core'
import { arrange, sizeOf, towerRow } from './layout'
import { Links } from './Links'
import { pace } from './pace'
import { Pows } from './Pows'
import { Rig } from './Rig'
import { Sky } from './Sky'
import { type Stage, StageContext } from './stage'
import { Talks } from './Talks'
import { Universe } from './Universe'

/** Every session is a universe in a glass bubble. Go from all of them, to one, to a file inside it. */
export default function Multiverse(props: ThemeProps) {
  const area = useRef<HTMLDivElement>(null!), labels = useRef<HTMLDivElement>(null!)
  const [run, setRun] = useState(0)
  const [sharpness, setSharpness] = useState(() => Math.min(1.75, Math.max(1, devicePixelRatio)))
  const soften = useCallback(() => setSharpness(s => Math.max(0.5, s * 0.7)), [])
  const [stage] = useState<Stage>(() => ({
    clock: { time: { value: 0 }, dt: 0, move: 0, ease: 1, calm: matchMedia('(prefers-reduced-motion: reduce)').matches },
    live: new Map(), hover: { id: null }, labels,
  }))
  return (
    <div ref={area} className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing">
      {/* legacy, linear and flat keep the colors exactly as the shaders write them. */}
      <Canvas key={run} legacy linear flat frameloop="never" dpr={sharpness} camera={{ fov: 40, near: 0.05, far: 300 }}
        onPointerMissed={e => { if (e.type === 'click') props.onUp() }}
        // After the graphics card was lost and came back, start the scene again.
        onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextrestored', () => setRun(n => n + 1), { once: true })}>
        <StageContext value={stage}>
          <Ticker stage={stage} onSlow={soften} />
          <Sky />
          <Sessions {...props} area={area} />
        </StageContext>
      </Canvas>
      <div ref={labels} className="pointer-events-none absolute inset-0 overflow-hidden" />
    </div>
  )
}

/**
 * Draws about 70 times a second, about 20 when the user looks elsewhere, and not at all in a hidden tab.
 * A computer that cannot keep up gets a softer picture instead of a slow one.
 */
function Ticker({ stage: { clock }, onSlow }: { stage: Stage; onSlow(): void }) {
  const advance = useThree(s => s.advance)
  useEffect(() => {
    const tooSlow = pace()
    let last = 0, before = 0, request = 0
    const loop = (ms: number) => {
      request = requestAnimationFrame(loop)
      if (before && tooSlow(ms - before)) onSlow()
      before = ms
      if (ms - last < (document.hasFocus() ? 12 : 48)) return
      last = ms
      advance(ms / 1000)
    }
    request = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(request)
  }, [advance, onSlow])
  useFrame((_, delta) => {
    clock.dt = Math.min(0.12, Math.max(0, delta))
    clock.move = clock.calm ? 0 : clock.dt
    clock.time.value += clock.move
    clock.ease = clock.calm ? 1 : 1 - Math.exp(-clock.dt * 3.8)
  }, -3)
  return null
}

function Sessions({ sessions, selected, file, layout, filter, lang, onPick, onFile, onUp, area }: ThemeProps & { area: React.RefObject<HTMLDivElement> }) {
  const tall = useThree(s => s.size.width < s.size.height * 1.05), high = useThree(s => s.size.height)
  const isDim = (s: Session) => !matches(filter, s)

  // Only these facts move universes, so other news does not.
  const facts = sessions.map(s => `${s.id}|${s.status}|${sizeOf(s)}|${s.startedAt}`).join('\n')
  const plan = useMemo(
    () => arrange(layout, sessions.map(s => ({ id: s.id, status: s.status, size: sizeOf(s) * (tall ? 0.86 : 1), order: s.startedAt })), tall),
    [facts, layout, tall], // eslint-disable-line -- `facts` stands for `sessions`
  )
  const oneLine = layout === 'tower' && towerRow(plan, sessions.length, high).oneLine
  return (
    <>
      <Core plan={plan} layout={layout} tall={tall} />
      <Links sessions={sessions} plan={plan} layout={layout} isDim={isDim} />
      <Talks sessions={sessions} plan={plan} layout={layout} isDim={isDim} />
      {sessions.map(s => (
        <Universe key={s.id} session={s} spot={plan.spots.get(s.id)!} layout={layout} tall={tall} oneLine={oneLine} lang={lang} dim={isDim(s)}
          view={!selected ? 'out' : selected === s.id ? 'in' : 'gone'} file={selected === s.id ? file : null}
          onPick={() => onPick(s.id)} onFile={onFile} />
      ))}
      <Rig plan={plan} layout={layout} tall={tall} selected={selected} file={file} area={area} onEnter={selected ? onFile : onPick} onUp={onUp} />
      <Pows selected={selected} file={file} lang={lang} />
    </>
  )
}
