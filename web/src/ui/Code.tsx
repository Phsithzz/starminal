import type { FileChange, Line } from '@starminal/shared'
import { useEffect, useMemo, useState } from 'react'
import { useText } from '../lib/i18n'
import type { Bit, Paint, Tone } from '../lib/paint'

type Props = { file: FileChange; paint: Paint | null; /** Show only this many lines. */ first?: number; className?: string }

/** The lines of an edit, in the colors of the terminal. */
export function Code({ file, paint, first = Infinity, className = 'text-[13.5px]' }: Props) {
  const text = useText()
  const bits = useMemo(() => paint?.(file.path, file.patch), [paint, file.path, file.patch])
  if (file.hidden) return <p className="px-3.5 py-3 text-mute">{text.file.hidden}</p>
  return (
    <pre className={`thin-scroll overflow-auto py-2.5 font-mono leading-relaxed wrap-anywhere whitespace-pre-wrap ${className}`}>
      {file.patch.slice(0, first).map((l, i) => <CodeLine key={i} line={l} bits={bits?.[i]} />)}
      {file.cut && first >= file.patch.length && <span className="block px-3.5 font-sans text-sm text-mute">{text.file.cut}</span>}
    </pre>
  )
}

/** The part that colors code comes a little later. Until then, and if it does not come, code is plain. */
export function usePaint(): Paint | null {
  const [paint, setPaint] = useState<Paint | null>(null)
  useEffect(() => {
    let here = true
    import('../lib/paint').then(m => { if (here) setPaint(() => m.paint) }, () => {})
    return () => { here = false }
  }, [])
  return paint
}

const LINE = { '+': 'bg-added-line text-code-changed', '-': 'bg-removed-line text-code-changed', ' ': 'text-code' }
const SIGN = { '+': 'text-added', '-': 'text-removed', ' ': '' }
const TONE: Record<Tone, string> = {
  word: 'text-code-word', make: 'text-code-make', name: 'text-code-name', given: 'text-code-given',
  text: 'text-code-text', value: 'text-code-value', note: 'text-code-note',
}

/** A line that is too long goes on under its own code, not under the sign. */
function CodeLine({ line, bits = [{ text: line.text }] }: { line: Line; bits?: Bit[] }) {
  return (
    <span className={`block pr-3.5 pl-[calc(0.875rem+2ch)] -indent-[2ch] ${LINE[line.sign]}`}>
      <span className={SIGN[line.sign]}>{line.sign} </span>
      <Words bits={bits} />
    </span>
  )
}

export const Words = ({ bits }: { bits: Bit[] }) => bits.map((b, i) => b.tone ? <span key={i} className={TONE[b.tone]}>{b.text}</span> : b.text)
