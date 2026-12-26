import type { FileChange, Session } from '@starminal/shared'
import { useState } from 'react'
import { useText } from '../lib/i18n'
import { Caption } from './kit/Caption'
import { Doing } from './SessionCard'

const SHORT = 8

type Props = { session: Session; file: string | null; open: boolean; onFile(path: string): void; onOpen(open: boolean): void }

/** What the session said and the newest edit of one file, all at once. */
export function FilePanel({ session: s, file, open, onFile, onOpen }: Props) {
  const text = useText()
  const index = Math.max(0, s.files.findIndex(f => f.path === file))
  const shown = s.files[index]
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 flex max-h-[46%] flex-col justify-end gap-2.5 *:pointer-events-auto wide:inset-y-4.5 wide:right-4.5 wide:left-auto wide:max-h-none wide:w-[min(388px,46%)]">
      {s.status === 'waiting' && <Caption title={text.waitsIn(text.app[s.app])}><Doing session={s} /></Caption>}
      {(s.status === 'done' || s.status === 'closed') && s.says && <Caption title={text.finished}><p className="line-clamp-6">{s.says}</p></Caption>}
      {shown && !open && (
        <button type="button" onClick={() => onOpen(true)} className="min-h-11 self-end border-3 border-paper bg-ink/95 px-4 font-hero text-[15px] font-semibold hover:bg-panel">
          {text.file.open}
        </button>
      )}
      {shown && open && (
        <section className="flex max-h-55 min-h-0 flex-col border-3 border-paper bg-ink/95 wide:max-h-107">
          <h2 className="flex items-center gap-2.5 border-b border-paper/20 pl-3.5 font-mono text-[14px]">
            <span className="min-w-0 flex-1 truncate text-left [direction:rtl]" title={shown.path}><bdi>{shown.path}</bdi></span>
            <span className="whitespace-nowrap"><span className="text-added">+{shown.added}</span> <span className="text-removed">−{shown.removed}</span></span>
            <button type="button" aria-label={text.file.close} title={text.file.close} onClick={() => onOpen(false)} className="grid size-11 shrink-0 place-items-center text-mute hover:bg-paper hover:text-ink">
              <svg viewBox="0 0 24 24" aria-hidden className="size-4.5 fill-none stroke-current stroke-3"><path d="m4 4 16 16M20 4 4 20" /></svg>
            </button>
          </h2>
          <Patch key={`${shown.path}:${shown.at}`} file={shown} />
          {s.files.length > 1 && (
            <nav className="flex items-center justify-between gap-2 border-t border-paper/20 px-1.5 text-[14px] text-mute">
              <PageButton disabled={index === s.files.length - 1} onClick={() => onFile(s.files[index + 1]!.path)}>{text.file.prev}</PageButton>
              {text.file.nth(s.files.length - index, s.files.length)}
              <PageButton disabled={index === 0} onClick={() => onFile(s.files[index - 1]!.path)}>{text.file.next}</PageButton>
            </nav>
          )}
        </section>
      )}
    </div>
  )
}

function PageButton(props: { disabled: boolean; onClick(): void; children: string }) {
  return <button type="button" className="min-h-11 px-2.5 text-paper disabled:cursor-default disabled:opacity-35" {...props} />
}

function Patch({ file }: { file: FileChange }) {
  const text = useText()
  const [all, setAll] = useState(false)
  const long = file.patch.length > SHORT + 1
  const lines = all || !long ? file.patch : file.patch.slice(0, SHORT)
  const tone = { '+': 'text-added', '-': 'text-removed', ' ': 'text-mute' }
  if (file.hidden) return <p className="px-3.5 py-3 text-mute">{text.file.hidden}</p>
  return (
    <>
      <pre className="thin-scroll overflow-auto px-3.5 py-2.5 font-mono text-[13.5px] leading-relaxed wrap-anywhere whitespace-pre-wrap">
        {lines.map((l, i) => <span key={i} className={`block ${tone[l.sign]}`}>{l.sign} {l.text}</span>)}
        {file.cut && lines.length === file.patch.length && <span className="block font-sans text-sm text-mute">{text.file.cut}</span>}
      </pre>
      {long && (
        <button type="button" onClick={() => setAll(!all)} className="min-h-11 border-t border-paper/20 px-3.5 font-semibold text-cap">
          {all ? text.file.less : text.file.showAll(file.patch.length)}
        </button>
      )}
    </>
  )
}
