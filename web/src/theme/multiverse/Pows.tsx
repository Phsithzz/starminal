import { Html } from '@react-three/drei'
import { useEffect, useRef, useState } from 'react'
import { onBeat } from '../../lib/beat'
import { TEXT, type Lang } from '../../lib/i18n'
import { Vector3 } from 'three'
import { atomAt, useStage } from './stage'

type Pow = { key: number; at: [number, number, number]; ok: boolean }

/** A comic burst over a universe when its tests pass or fail. */
export function Pows({ selected, file, lang }: { selected: string | null; file: string | null; lang: Lang }) {
  const { live, labels } = useStage()
  const [pows, setPows] = useState<Pow[]>([])
  const count = useRef(0)
  const [opened] = useState(() => performance.now())

  useEffect(() => onBeat(beat => {
    const u = live.get(beat.session)
    if (beat.kind !== 'test' || !u || (selected && selected !== beat.session) || performance.now() - opened < 1000) return
    const key = ++count.current, above = u.zoom > 0.5 ? u.planet * 0.85 : u.bubble * u.scale * 0.85
    // Next to an open file the planet is mostly out of view, so the burst goes above the file.
    const slot = file ? u.slots.get(file) : undefined
    const at = slot === undefined ? new Vector3(0, above, 0) : atomAt(slot, u.planet, new Vector3()).add(new Vector3(0, u.planet * 0.3, 0))
    at.add(u.home)
    setPows(p => [...p, { key, at: at.toArray(), ok: beat.ok ?? true }])
    setTimeout(() => setPows(p => p.filter(x => x.key !== key)), 1700)
  }), [live, selected, file, opened])

  return pows.map(p => (
    <Html key={p.key} position={p.at} center portal={labels} zIndexRange={[9, 6]} style={{ pointerEvents: 'none' }}>
      <div className="grid h-29.5 w-42 place-items-center">
        <span aria-hidden className="burst absolute inset-0 translate-x-1 translate-y-1.25 bg-black" />
        <span aria-hidden className={`burst absolute inset-0 ${p.ok ? 'bg-good' : 'bg-brand'}`} />
        <b className="relative animate-pow font-hero text-[25px] leading-none font-extrabold text-white italic text-shadow-comic">{p.ok ? TEXT[lang].pass : TEXT[lang].fail}</b>
      </div>
    </Html>
  ))
}
