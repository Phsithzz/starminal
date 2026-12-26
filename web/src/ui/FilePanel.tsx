import type { FileChange, Session } from '@starminal/shared'
import { lazy, Suspense, useState } from 'react'
import { gist } from '../lib/format'
import { useText } from '../lib/i18n'
import type { Paint } from '../lib/paint'
import { Code, usePaint } from './Code'
import { FileList, FileSteps, FileTabs, FileTitle } from './Files'
import { BigPage } from './kit/BigPage'
import { Caption } from './kit/Caption'
import { IconButton } from './kit/IconButton'
import { Doing } from './SessionCard'

const SHORT = 8

const Plain = ({ text }: { text: string }) => <p className="whitespace-pre-wrap">{text}</p>
const Prose = lazy(() => import('./Prose').catch(() => ({ default: Plain })))

type Props = { session: Session; file: string | null; open: boolean; onFile(path: string): void; onOpen(open: boolean): void }

/** What the session said and the newest edit of one file, all at once. */
export function FilePanel({ session: s, file, open, onFile, onOpen }: Props) {
  const text = useText()
  const paint = usePaint()
  // What the user reads over the whole screen stays the same while the session goes on.
  const [big, setBig] = useState<{ says: string } | { path: string } | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const shown = s.files.find(f => f.path === file) ?? s.files[0]
  const read = big && 'path' in big ? s.files.find(f => f.path === big.path) ?? s.files[0] : undefined
  const close = () => setBig(null)
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 flex max-h-[46%] flex-col justify-end gap-2.5 *:pointer-events-auto wide:inset-y-4.5 wide:right-4.5 wide:left-auto wide:max-h-none wide:w-[min(388px,46%)]">
      {s.status === 'waiting' && <Caption title={text.waitsIn(text.app[s.app])}><Doing session={s} /></Caption>}
      {(s.status === 'done' || s.status === 'closed') && s.says && (
        <Caption title={text.finished} action={<IconButton icon="grow" label={text.readSays} onClick={() => setBig({ says: s.says! })} />}>
          <p className="line-clamp-6">{gist(s.says)}</p>
        </Caption>
      )}
      {shown && !open && (
        <button type="button" onClick={() => onOpen(true)} className="min-h-11 self-end border-3 border-paper bg-ink/95 px-4 font-hero text-[15px] font-semibold hover:bg-panel">
          {text.file.open}
        </button>
      )}
      {shown && open && (
        <section className="flex max-h-55 min-h-0 flex-col border-3 border-paper bg-ink/95 wide:max-h-107">
          <div className="flex items-center border-b border-paper/20 pl-3.5">
            <FileTitle file={shown} />
            <span className="w-2" />
            <IconButton icon="grow" label={text.file.read} onClick={() => setBig({ path: shown.path })} />
            <IconButton icon="close" label={text.file.close} onClick={() => onOpen(false)} />
          </div>
          {listOpen
            ? <FileList files={s.files} at={shown} missing={s.touched.length - s.files.length} onFile={path => { onFile(path); setListOpen(false) }} />
            : <Patch key={`${shown.path}:${shown.at}`} file={shown} paint={paint} />}
          <FileSteps files={s.files} at={shown} onFile={onFile} list={{ open: listOpen, onToggle: () => setListOpen(!listOpen) }} />
        </section>
      )}

      {read && (
        <BigPage name={read.path} title={<FileTitle file={read} />} close={text.close} onClose={close}
          top={<FileTabs files={s.files} at={read} onFile={path => setBig({ path })} />}
          foot={<FileSteps files={s.files} at={read} onFile={path => setBig({ path })} />}>
          <Code file={read} paint={paint} className="text-[15px] wide:text-base" />
        </BigPage>
      )}
      {big && 'says' in big && (
        <BigPage name={text.finished} title={<b className="font-hero text-2xl font-extrabold text-cap italic">{text.finished}</b>} close={text.close} onClose={close}>
          <div className="mx-auto max-w-[80ch] px-4 py-5 text-[17px] leading-relaxed wrap-anywhere wide:py-8">
            <Suspense fallback={<Plain text={big.says} />}><Prose text={big.says} /></Suspense>
          </div>
        </BigPage>
      )}
    </div>
  )
}

/** The first lines of an edit, and the rest when the user asks for it. */
function Patch({ file, paint }: { file: FileChange; paint: Paint | null }) {
  const text = useText()
  const [all, setAll] = useState(false)
  const long = file.patch.length > SHORT + 1
  return (
    <>
      <Code file={file} paint={paint} first={all || !long ? undefined : SHORT} />
      {long && (
        <button type="button" onClick={() => setAll(!all)} className="min-h-11 border-t border-paper/20 px-3.5 font-semibold text-cap">
          {all ? text.file.less : text.file.showAll(file.patch.length)}
        </button>
      )}
    </>
  )
}
