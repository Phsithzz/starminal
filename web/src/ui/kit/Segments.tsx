/** One slanted block for each step: finished, running now, or still to come. */
export function Segments({ states }: { states: ('todo' | 'doing' | 'done')[] }) {
  const tone = { done: 'bg-paper', doing: 'bg-paper/55', todo: 'bg-paper/20' }
  return (
    <span aria-hidden className="flex min-w-0 flex-1 gap-0.75">
      {states.map((s, i) => <span key={i} className={`slant h-1.75 min-w-0 flex-1 ${tone[s]}`} />)}
    </span>
  )
}
