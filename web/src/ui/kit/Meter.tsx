/** A slanted bar that is filled to a percent. */
export function Meter({ percent, label }: { percent: number; label: string }) {
  const width = Math.min(100, Math.max(0, percent))
  return (
    <span role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={width} className="slant block h-2.5 overflow-hidden bg-paper/17">
      <span className="block h-full bg-paper transition-[width] duration-500" style={{ width: `${width}%` }} />
    </span>
  )
}
