import type { Change, State } from '@starminal/shared'
import type { Link } from '../lib/link'

export type Receiver = { load(state: State): void; change(change: Change): void; setLink(link: Link): void }
/** Starts to deliver data and returns a function that stops it. */
export type Source = (to: Receiver) => () => void
