import type { Limit } from '@starminal/shared'
import { TEXT, type Lang } from './i18n'

/** The two biggest units, such as `1h 12m`. */
export function duration(ms: number, lang: Lang): string {
  const u = TEXT[lang].units
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(seconds / 86400), h = Math.floor(seconds / 3600) % 24, m = Math.floor(seconds / 60) % 60
  if (d) return `${d}${u.d} ${h}${u.h}`
  if (h) return `${h}${u.h} ${m}${u.m}`
  return m ? `${m}${u.onlyM}` : `${seconds}${u.s}`
}

/** After its reset time a limit starts over, so the old percent means nothing until new data comes. */
export function limitView(limit: Limit, now: number): { percent: number | null; resetIn: number | null } {
  if (!limit.resetsAt) return { percent: Math.round(limit.percentUsed), resetIn: null }
  const resetIn = Date.parse(limit.resetsAt) - now
  return resetIn > 0 ? { percent: Math.round(limit.percentUsed), resetIn } : { percent: null, resetIn: null }
}

/** A long path keeps its file name, which says more than its first folders. Commands stay as they are. */
export const shortTarget = (target: string) => (target.length > 44 && !target.includes(' ') && target.includes('/') ? `…/${baseName(target)}` : target)

export const baseName = (path: string) => path.split('/').at(-1) ?? path
