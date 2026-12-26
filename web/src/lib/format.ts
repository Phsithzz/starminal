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

/** The start of a long answer as one line of plain words, for a small place. */
export function gist(text: string, max = 400): string {
  const flat = text.slice(0, max * 4)
    .replace(/^[ \t]*```.*$/gm, '')
    .replace(/^[ \t:|-]*---[ \t:|-]*$/gm, '')
    .replace(/^[ \t]*\|.*$/gm, row => row.replaceAll('|', ' '))
    .replace(/^[ \t]*(#{1,6}|[-*+>])[ \t]+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/\s+/g, ' ').trim()
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat
}

/** A short name for each path. Files with the same name also get the folders that tell them apart. */
export function namesOf(paths: string[]): Map<string, string> {
  const tail = (path: string, parts: number) => path.split('/').slice(-parts).join('/')
  return new Map(paths.map(path => {
    let parts = 1
    while (tail(path, parts) !== path && paths.some(p => p !== path && tail(p, parts) === tail(path, parts))) parts++
    return [path, tail(path, parts)]
  }))
}
