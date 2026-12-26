import type { ReactNode } from 'react'

type Option<T extends string> = { value: T; text: ReactNode }

/** Pick one of a few. The chosen one looks like paper. */
export function Switch<T extends string>({ label, options, value, onChange }: { label: string; options: Option<T>[]; value: T; onChange(value: T): void }) {
  return (
    <div role="group" aria-label={label} className="flex divide-x divide-paper/30 border-2 border-paper bg-panel">
      {options.map(o => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2.5 font-hero font-semibold whitespace-nowrap aria-pressed:bg-paper aria-pressed:text-ink">
          {o.text}
        </button>
      ))}
    </div>
  )
}
