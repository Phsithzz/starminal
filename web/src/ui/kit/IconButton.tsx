const ICONS = { close: 'm4 4 16 16M20 4 4 20', grow: 'M14 4h6v6m0-6-7 7m-3 9H4v-6m0 6 7-7' }

type Props = { icon: keyof typeof ICONS; label: string; onClick(): void }

/** A button with only a picture. Its label shows when the mouse rests on it. */
export function IconButton({ icon, label, onClick }: Props) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-11 shrink-0 place-items-center opacity-75 hover:bg-current/15 hover:opacity-100">
      <svg viewBox="0 0 24 24" aria-hidden className="size-4.5 fill-none stroke-current stroke-3"><path d={ICONS[icon]} /></svg>
    </button>
  )
}
