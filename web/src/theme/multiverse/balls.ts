import type { FileChange, Line } from '@starminal/shared'

export const MAX_BALLS = 40

/** Two balls for each line. A change that is not shown whole gets a mix by its real count. */
export function ballsOf(file: FileChange): Line['sign'][] {
  const lines = file.patch.filter(l => l.text.trim()).map(l => l.sign)
  const all = file.added + file.removed
  if (lines.length && lines.filter(s => s !== ' ').length >= all) return lines.slice(0, MAX_BALLS / 2).flatMap(s => [s, s])
  const count = Math.min(MAX_BALLS, Math.max(4, all * 2)), green = Math.round((count * file.added) / Math.max(1, all))
  return Array.from({ length: count }, (_, i) => (all === 0 ? ' ' : i < green ? '+' : '-'))
}
