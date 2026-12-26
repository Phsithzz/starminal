import type { FileChange } from '@starminal/shared'
import { useEffect, useRef } from 'react'
import { namesOf } from '../lib/format'
import { useText } from '../lib/i18n'

type Props = { files: FileChange[]; at: FileChange; onFile(path: string): void }

export function FileTitle({ file }: { file: FileChange }) {
  return (
    <h2 className="flex min-w-0 flex-1 items-center gap-2.5 font-mono text-[14px]">
      <span className="min-w-0 flex-1 truncate text-left [direction:rtl]" title={file.path}><bdi>{file.path}</bdi></span>
      <Counts file={file} />
    </h2>
  )
}

const Counts = ({ file }: { file: FileChange }) =>
  <span className="whitespace-nowrap"><span className="text-added">+{file.added}</span> <span className="text-removed">−{file.removed}</span></span>

/** Goes to the edit before or after this one. The count in the middle opens the list, where there is one. */
export function FileSteps({ files, at, onFile, list }: Props & { list?: { open: boolean; onToggle(): void } }) {
  const text = useText()
  const index = files.indexOf(at), count = text.file.nth(files.length - index, files.length)
  if (files.length < 2) return null
  return (
    <div className="flex items-center justify-between gap-2 border-t border-paper/20 px-1.5 text-[14px] text-mute">
      <StepButton disabled={index === files.length - 1} onClick={() => onFile(files[index + 1]!.path)}>{text.file.prev}</StepButton>
      {list ? (
        <button type="button" aria-expanded={list.open} onClick={list.onToggle} className="flex min-h-11 items-center gap-1.5 px-2.5 text-paper hover:bg-panel">
          {count}<svg viewBox="0 0 12 12" aria-hidden className={`size-3 fill-current ${list.open ? 'rotate-180' : ''}`}><path d="M1 8.5 6 3l5 5.5z" /></svg>
        </button>
      ) : count}
      <StepButton disabled={index === 0} onClick={() => onFile(files[index - 1]!.path)}>{text.file.next}</StepButton>
    </div>
  )
}

function StepButton(props: { disabled: boolean; onClick(): void; children: string }) {
  return <button type="button" className="min-h-11 px-2.5 text-paper disabled:cursor-default disabled:opacity-35" {...props} />
}

/** Every file of the session, the newest first. */
export function FileList({ files, at, onFile, missing }: Props & { /** How many older files are not here. */ missing: number }) {
  const text = useText(), names = namesOf(files.map(f => f.path))
  return (
    <nav aria-label={text.label.files} className="thin-scroll min-h-0 overflow-y-auto font-mono text-[13.5px]">
      {files.map(f => (
        <button key={f.path} type="button" title={f.path} aria-current={f === at || undefined} onClick={() => onFile(f.path)}
          className={`flex min-h-11 w-full items-center gap-2.5 border-l-3 px-3.5 hover:bg-panel wide:min-h-9 ${f === at ? 'border-cap bg-panel' : 'border-transparent'}`}>
          <span className="min-w-0 flex-1 truncate">{names.get(f.path)}</span><Counts file={f} />
        </button>
      ))}
      {missing > 0 && <p className="px-4 py-2 font-sans text-sm text-mute">{text.file.missing(missing)}</p>}
    </nav>
  )
}

/** The same files as tabs, in the order of the steps: the newest is last. */
export function FileTabs({ files, at, onFile }: Props) {
  const text = useText(), names = namesOf(files.map(f => f.path))
  const row = useRef<HTMLElement>(null)
  useEffect(() => { row.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [at.path])
  if (files.length < 2) return null
  return (
    // A mouse has one wheel, so it moves the tabs sideways.
    <nav ref={row} aria-label={text.label.files} onWheel={e => { e.currentTarget.scrollLeft += e.deltaY }} className="thin-scroll flex shrink-0 overflow-x-auto bg-page font-mono text-[13.5px]">
      {files.toReversed().map(f => (
        <button key={f.path} type="button" title={f.path} aria-current={f === at || undefined} onClick={() => onFile(f.path)}
          className={`min-h-11 shrink-0 border-t-3 border-r border-r-paper/20 px-4 whitespace-nowrap ${f === at ? 'border-t-cap bg-ink text-paper' : 'border-t-transparent border-b border-b-paper/20 text-mute hover:bg-panel hover:text-paper'}`}>
          {names.get(f.path)}
        </button>
      ))}
      <span className="flex-1 border-b border-paper/20" />
    </nav>
  )
}
