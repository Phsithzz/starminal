import type { ReactNode } from 'react'

/** The yellow box that tells the story in a comic panel. */
export function Caption({ title, action, children }: { title: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="border-3 border-black bg-cap px-4 pt-2.5 pb-3 text-cap-ink">
      <div className="flex items-center justify-between">
        <b className="block font-hero text-[19px] leading-tight font-extrabold italic">{title}</b>
        {action && <span className="-my-2.5 -mr-4">{action}</span>}
      </div>
      {children}
    </div>
  )
}
