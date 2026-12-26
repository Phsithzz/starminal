import type { Session } from '@starminal/shared'
import { useText } from '../lib/i18n'
import { countFor, FILTERS, type Filter } from '../lib/sessions'

export function FilterBar({ sessions, value, onChange }: { sessions: Session[]; value: Filter; onChange(filter: Filter): void }) {
  const text = useText()
  return (
    <div role="group" aria-label={text.label.filter} className="sticky top-0 z-10 flex gap-0.5 overflow-x-auto border-b-3 border-black bg-page px-3 py-2">
      {FILTERS.map(f => (
        <button key={f} type="button" aria-pressed={f === value} onClick={() => onChange(f)}
          className="group min-h-11 px-3 font-hero text-[14.5px] font-semibold whitespace-nowrap text-mute aria-pressed:cut-corners aria-pressed:bg-paper aria-pressed:text-ink">
          {text.filter[f]} <b className="ml-0.5 text-paper group-aria-pressed:text-ink">{countFor(f, sessions)}</b>
        </button>
      ))}
    </div>
  )
}
