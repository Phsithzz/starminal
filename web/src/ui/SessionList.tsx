import type { Session } from '@starminal/shared'
import { useEffect, useRef } from 'react'
import { useText } from '../lib/i18n'
import type { Link } from '../lib/link'
import type { Reach } from '../lib/reach'
import { matches, sortForList, type Filter } from '../lib/sessions'
import { Caption } from './kit/Caption'
import { SessionCard } from './SessionCard'

type Props = { sessions: Session[]; link: Link; reach: Reach | null; now: number; filter: Filter; selected: string | null; onPick(id: string | null): void }

export function SessionList({ sessions, link, reach, now, filter, selected, onPick }: Props) {
  const text = useText()
  const open = useRef<HTMLLIElement>(null)
  useEffect(() => {
    // On a phone the list is a part of the page, so this would push the scene out of view.
    if (matchMedia('(min-width: 861px)').matches) open.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selected])

  const shown = sortForList(sessions).filter(s => matches(filter, s))
  if (link === 'locked') return <div className="p-3"><Caption title={text.locked.title}>{text.locked.body}</Caption></div>
  // Without an answer from the server nobody knows yet whether there are sessions.
  if (!sessions.length && link !== 'live' && link !== 'sample') return null
  if (!sessions.length) return <div className="p-3"><Caption title={text.empty.title}>{text.empty.body}</Caption></div>
  if (!shown.length) return <p className="p-5 text-mute">{text.empty.filtered}</p>
  return (
    <ul className="grid gap-2.5 p-3">
      {shown.map(s => (
        <li key={s.id} ref={s.id === selected ? open : null} className="min-w-0 scroll-mt-19">
          <SessionCard session={s} reach={reach} now={now} open={s.id === selected} onToggle={() => onPick(s.id === selected ? null : s.id)} />
        </li>
      ))}
    </ul>
  )
}
