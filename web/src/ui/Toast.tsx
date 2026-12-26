import type { Session } from '@starminal/shared'
import { useEffect } from 'react'
import { useText } from '../lib/i18n'
import { nameOf } from '../lib/sessions'
import { Doing } from './SessionCard'

/** Tells the user that a session began to wait. A click goes there. */
export function Toast({ session, onOpen, onClose }: { session: Session; onOpen(): void; onClose(): void }) {
  const text = useText()
  useEffect(() => {
    const timer = setTimeout(onClose, 9000)
    return () => clearTimeout(timer)
  }, [session.id, onClose])
  return (
    <button type="button" onClick={onOpen} className="fixed top-26 right-4 z-30 max-w-[min(350px,calc(100%-2rem))] border-3 border-black bg-cap px-4 pt-2.5 pb-3.5 leading-snug text-cap-ink shadow-comic">
      <b className="block font-hero text-xl leading-tight font-extrabold italic">{text.alert(nameOf(session))}</b>
      <span className="line-clamp-3" role="status"><Doing session={session} /></span>
    </button>
  )
}
