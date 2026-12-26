import type { ReactNode } from 'react'

/** A small name with its value below. Goes inside a `<dl>`. */
export function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-mute">{name}</dt>
      <dd className="font-hero text-base font-semibold whitespace-nowrap">{children}</dd>
    </div>
  )
}
