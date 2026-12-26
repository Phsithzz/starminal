import { fakeState, playFake } from '@starminal/shared'
import type { Source } from './types'

export const sampleSource: Source = to => {
  to.load(fakeState(Date.now()))
  to.setLink('sample')
  return playFake(to.change)
}
