import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './IconButton'

type Props = { name: string; title: ReactNode; close: string; onClose(): void; top?: ReactNode; foot?: ReactNode; children: ReactNode }

/** Something to read over the whole screen. Escape, the cross and a click beside it close it. */
export function BigPage({ name, title, close, onClose, top, foot, children }: Props) {
  const box = useRef<HTMLDialogElement>(null!)
  useLayoutEffect(() => {
    const dialog = box.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return createPortal(
    <dialog ref={box} aria-label={name}
      onCancel={e => { e.preventDefault(); onClose() }}
      onClose={() => { if (!box.current?.open) onClose() }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
      className="fixed inset-0 m-auto flex h-[calc(100dvh-1.5rem)] max-h-none w-[calc(100vw-1.5rem)] max-w-none flex-col border-3 border-paper bg-ink text-paper backdrop:bg-black/70 wide:h-[calc(100dvh-3rem)] wide:w-[calc(100vw-4rem)]">
      <header className="flex items-center gap-3 border-b border-paper/20 pl-4 wide:pl-6">
        <div className="min-w-0 flex-1">{title}</div>
        <IconButton icon="close" label={close} onClick={onClose} />
      </header>
      {top}
      {/* Something else to read starts at its top. */}
      <div key={name} className="thin-scroll min-h-0 flex-1 overflow-auto">{children}</div>
      {foot}
    </dialog>,
    document.body,
  )
}
