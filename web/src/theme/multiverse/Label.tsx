import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import type { Status } from '@starminal/shared'
import { useRef } from 'react'
import { type Group, Vector3 } from 'three'
import { useStage } from './stage'

type Props = {
  title: string; note?: string; kind: 'below' | 'side' | 'file'; status?: Status
  shown: boolean; /** Name and note on one line. */ oneLine?: boolean; /** Wait for the camera to arrive before showing. */ late?: boolean; onClick?: () => void
}

const SHAPE = {
  below: '-translate-x-1/2 max-w-30 border-2 px-2 pt-0.75 pb-1 text-center font-hero text-[14px] leading-tight font-bold text-balance italic wide:max-w-44 wide:px-3 wide:text-base',
  side: 'ml-6.5 max-w-[min(9.5rem,var(--room))] -translate-y-1/2 whitespace-nowrap border-2 px-3 pt-0.5 pb-1 text-left font-hero text-[14px] leading-tight font-bold italic wide:max-w-[min(20rem,var(--room))] wide:text-base before:absolute before:top-1/2 before:right-full before:w-6.5 before:border-t-2 before:border-paper',
  file: '-translate-x-1/2 border px-2.5 py-0.75 font-mono text-sm font-medium',
}

/** The line between a bubble and the name beside it, `ml-6.5` in pixels. */
const SIDE_GAP = 26

/** A name in the 3D scene. It is a real button, so the keyboard reaches it too. */
export function Label({ title, note, kind, status, shown, oneLine, late, onClick }: Props) {
  const { labels } = useStage()
  const place = useRef<Group>(null!), button = useRef<HTMLButtonElement>(null), at = useRef(new Vector3()).current

  // A name beside its bubble is as wide as the room up to the edge of the picture.
  useFrame(({ camera, size }) => {
    if (kind !== 'side' || !button.current) return
    const x = (place.current.getWorldPosition(at).project(camera).x / 2 + 0.5) * size.width
    button.current.style.setProperty('--room', `${Math.max(80, Math.round(size.width - x - SIDE_GAP - 12))}px`)
  })
  const paint = status === 'waiting' ? 'border-black bg-wait text-black' : 'border-paper bg-ink text-paper'
  return (
    <group ref={place}><Html portal={labels} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <button ref={button} type="button" onClick={onClick} disabled={!shown}
        className={`relative w-max transition-opacity duration-300 ${SHAPE[kind]} ${paint} ${shown ? `pointer-events-auto opacity-100 ${late ? 'delay-600' : ''}` : 'opacity-0'}`}>
        <span className={oneLine ? 'flex items-baseline gap-2.5' : 'block'}>
          <span className={kind === 'side' ? `block truncate ${oneLine ? 'shrink-0 max-w-full wide:max-w-48' : ''}` : note ? '' : 'block truncate'}>{title}</span>
          {note && <small className={`font-sans text-sm leading-snug font-normal not-italic opacity-85 ${kind === 'side' ? 'block truncate' : 'line-clamp-2 wrap-anywhere'}`}>{note}</small>}
        </span>
      </button>
    </Html></group>
  )
}
