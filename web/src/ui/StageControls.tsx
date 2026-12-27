import type { Session } from '@starminal/shared'
import { namesOf } from '../lib/format'
import { useText } from '../lib/i18n'
import { LAYOUTS, nameOf, type LayoutMode } from '../lib/sessions'
import { Switch } from './kit/Switch'

type Props = {
  session: Session | undefined; file: string | null; layout: LayoutMode; sceneFailed: boolean
  onAll(): void; onSession(): void; onUp(): void; onLayout(layout: LayoutMode): void
}

/** Where you are, how to get out, and how the universes are arranged. */
export function StageControls({ session, file, layout, sceneFailed, onAll, onSession, onUp, onLayout }: Props) {
  const text = useText()
  const path = [
    { name: text.all, go: onAll },
    ...(session ? [{ name: nameOf(session), go: onSession }] : []),
    ...(session && file ? [{ name: namesOf(session.files.map(f => f.path)).get(file) ?? file, go: () => {} }] : []),
  ]
  const hint = sceneFailed ? text.noScene
    : !session ? text.hint.all
    : session.seenOnly ? text.hint.seenOnly
    : !session.files.length ? text.hint.noFiles
    : file ? text.hint.file : text.hint.session
  return (
    <>
      <nav aria-label={text.label.path} className={`absolute top-3 left-3 z-10 max-w-[calc(100%-1.5rem)] flex-wrap gap-0.5 wide:top-4 wide:left-4.5 ${session ? 'flex' : 'hidden min-[930px]:flex'}`}>
        {path.map((p, i) => (
          <button key={i} type="button" onClick={p.go} aria-current={i === path.length - 1 ? 'location' : undefined}
            className={`-mr-2 min-h-11 max-w-37 truncate bg-panel pr-5 font-hero text-[15px] font-semibold wide:max-w-52 ${i ? 'crumb pl-6' : 'crumb-first pl-4'} aria-[current]:bg-paper aria-[current]:text-ink`}>
            {p.name}
          </button>
        ))}
      </nav>
      {session && (
        <button type="button" onClick={onUp} className="absolute top-16 left-3 z-10 flex min-h-12.5 items-center gap-2 border-3 border-black bg-cap pr-5 pl-3.5 font-hero text-lg font-bold text-cap-ink italic hover:bg-white wide:top-17.5 wide:left-4.5">
          <svg viewBox="0 0 24 24" aria-hidden className="size-5.5 fill-none stroke-current stroke-[2.6]"><circle cx="10" cy="10" r="7" /><path d="m15.5 15.5 6 6M6.5 10h7" /></svg>
          {text.zoomOut}
        </button>
      )}
      {!session && !sceneFailed && (
        <div className="absolute top-3 left-3 z-10 wide:top-4 wide:right-4.5 wide:left-auto">
          <Switch label={text.label.layout} value={layout} onChange={onLayout} options={LAYOUTS.map(value => ({ value, text: <><LayoutIcon mode={value} />{text.layout[value]}</> }))} />
        </div>
      )}
      <p className="pointer-events-none absolute bottom-3.5 left-5 text-[14px] text-soft max-wide:has-[+*]:hidden">{hint}</p>
    </>
  )
}

function LayoutIcon({ mode }: { mode: LayoutMode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5.5 flex-none fill-none stroke-current stroke-[1.8]">
      {mode === 'web' && <><circle cx="12" cy="12" r="2.6" /><circle cx="4.5" cy="6" r="2.4" /><circle cx="19.5" cy="6" r="2.4" /><circle cx="6.5" cy="19.5" r="2.4" /><circle cx="18" cy="19" r="2.4" /><path d="m6.5 7.6 3.4 2.6M17.5 7.6l-3.4 2.6M8 17.6l2.4-3.3M16.6 17.1l-2.8-3" /></>}
      {mode === 'rings' && <><ellipse cx="12" cy="6" rx="6" ry="2.4" /><ellipse cx="12" cy="12" rx="8.5" ry="3" /><ellipse cx="12" cy="18.4" rx="10.6" ry="3.4" /></>}
      {mode === 'tower' && <path d="M5 4.5h14M5 9.5h14M5 14.5h14M5 19.5h14" strokeWidth="3" strokeLinecap="round" />}
    </svg>
  )
}
