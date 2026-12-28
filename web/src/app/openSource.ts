import { readText, save } from '../lib/saved'
import { tradePass } from '../source/enter'
import { liveSource } from '../source/live'
import { pickSource } from '../source/pick'
import { sampleSource } from '../source/sample'
import type { Source } from '../source/types'

/** Connects the page to its data. */
export const openSource: Source = to => {
  const pick = pickSource({
    isLive: document.querySelector('meta[name=starminal]') !== null,
    hash: location.hash,
    saved: readText('key'),
  })
  if (location.hash.startsWith('#pass=')) history.replaceState(null, '', location.pathname + location.search)
  if (pick.kind === 'sample') return sampleSource(to)
  if (pick.kind === 'live') return liveSource({ key: pick.key })(to)
  if (pick.kind === 'locked') { to.setLink('locked'); return () => {} }

  let stop = () => {}, isStopped = false
  to.setLink('connecting')
  void tradePass(pick.pass).then(given => {
    // An address that was used before may still be opened again in the browser that knows the key.
    const key = given ?? pick.saved
    if (isStopped) return
    if (!key) return to.setLink('locked')
    save('key', key)
    stop = liveSource({ key })(to)
  })
  return () => { isStopped = true; stop() }
}
