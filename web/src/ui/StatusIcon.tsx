import type { Status } from '@starminal/shared'

export function StatusIcon({ status }: { status: Status }) {
  return (
    <svg viewBox="0 0 14 14" aria-hidden className="size-3.5 flex-none">
      {status === 'working' && <circle cx="7" cy="7" r="4.5" className="fill-paper" />}
      {status === 'waiting' && <><path d="M7 .8 13.6 13H.4z" className="fill-wait" /><path d="M7 5v4M7 10.4v1.2" className="stroke-black" strokeWidth="1.5" /></>}
      {status === 'done' && <><circle cx="7" cy="7" r="6.5" className="fill-good" /><path d="m3.9 7.2 2.2 2.2 4-4.4" className="fill-none stroke-white" strokeWidth="1.6" /></>}
      {status === 'closed' && <circle cx="7" cy="7" r="5" className="fill-none stroke-mute" strokeWidth="1.6" />}
    </svg>
  )
}
