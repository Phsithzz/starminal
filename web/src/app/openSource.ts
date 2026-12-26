import { readText, save } from '../lib/saved'
import { liveSource } from '../source/live'
import { pickSource } from '../source/pick'
import { sampleSource } from '../source/sample'
import type { Source } from '../source/types'

/** Connects the page to its data. The key leaves the address bar at once, so nobody copies it with the address. */
export const openSource: Source = to => {
  const pick = pickSource({
    isLive: document.querySelector('meta[name=starminal]') !== null,
    hash: location.hash,
    saved: readText('key'),
  })
  if (location.hash.startsWith('#key=')) history.replaceState(null, '', location.pathname + location.search)
  if (pick.kind === 'sample') return sampleSource(to)
  if (pick.kind === 'locked') { to.setLink('locked'); return () => {} }
  save('key', pick.key)
  return liveSource({ key: pick.key })(to)
}
