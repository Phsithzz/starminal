import type { ReactNode } from 'react'

/** The yellow box that tells the story in a comic panel. */
export function Caption({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border-3 border-black bg-cap px-4 pt-2.5 pb-3 text-cap-ink">
      <b className="block font-hero text-[19px] leading-tight font-extrabold italic">{title}</b>
      {children}
    </div>
  )
}
