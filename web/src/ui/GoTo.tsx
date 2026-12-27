import type { Found, Session } from '@starminal/shared'
import { useState } from 'react'
import { useText } from '../lib/i18n'
import { vscodeLink, type Reach } from '../lib/reach'

const LOOK = 'flex min-h-11 w-full items-center justify-center gap-2 border-3 border-black bg-cap px-3 font-hero text-lg font-bold text-cap-ink italic hover:bg-white disabled:opacity-60'

/** Leads to the window where the session really runs, because only there it can be answered. */
export function GoTo({ session, go }: { session: Session; go: Reach['go'] }) {
  const text = useText()
  const [found, setFound] = useState<Found | null>(null), [isLooking, setLooking] = useState(false)
  const look = async () => {
    setLooking(true)
    setFound(await go(session.id))
    setLooking(false)
  }
  const label = <><Icon />{text.goTo.button}</>
  return (
    <div className="relative mx-2.5 mb-2.5">
      {session.app === 'vscode'
        ? <a href={vscodeLink(session.id)} className={LOOK}>{label}</a>
        : <button type="button" onClick={() => void look()} disabled={isLooking} className={LOOK}>{label}</button>}
      {found && found !== 'front' && <p role="status" className="bg-ink/84 px-3 py-2 text-sm">{text.goTo[found]}</p>}
    </div>
  )
}

const Icon = () => <svg viewBox="0 0 24 24" aria-hidden className="size-5 flex-none fill-none stroke-current stroke-[2.6]"><path d="M10 4H3v17h17v-7M14 3h7v7M21 3l-9.5 9.5" /></svg>
