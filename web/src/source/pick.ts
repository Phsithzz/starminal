import { isKey } from './enter'

type Page = {
  /** The page comes from the Starminal server, which says so in the page. */
  isLive: boolean
  hash: string
  saved: string | null
}
export type Pick = { kind: 'live'; key: string } | { kind: 'pass'; pass: string; saved: string | null } | { kind: 'locked' } | { kind: 'sample' }

/** Made-up sessions never show on the real page, not even when its key is missing. */
export function pickSource({ isLive, hash, saved: text }: Page): Pick {
  if (!isLive) return { kind: 'sample' }
  const pass = hash.match(/^#pass=([\w-]{43})$/)?.[1], saved = isKey(text) ? text : null
  if (pass) return { kind: 'pass', pass, saved }
  return saved ? { kind: 'live', key: saved } : { kind: 'locked' }
}
