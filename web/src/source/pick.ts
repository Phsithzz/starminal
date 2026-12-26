type Page = {
  /** The page comes from the Starminal server, which says so in the page. */
  isLive: boolean
  hash: string
  saved: string | null
}
export type Pick = { kind: 'live'; key: string } | { kind: 'locked' } | { kind: 'sample' }

const KEY = /^[\w-]{43}$/

/** Made-up sessions never show on the real page, not even when its key is missing. */
export function pickSource({ isLive, hash, saved }: Page): Pick {
  if (!isLive) return { kind: 'sample' }
  const given = hash.match(/^#key=(.*)$/)?.[1]
  const key = [given, saved].find(k => k && KEY.test(k))
  return key ? { kind: 'live', key } : { kind: 'locked' }
}
