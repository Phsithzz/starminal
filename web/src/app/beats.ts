import type { Change } from '@starminal/shared'
import type { Beat } from '../lib/beat'

/** What the 3D scene reacts to. An edit counts when it lands, a test when its result is known. */
export function beatOf(change: Change): Beat | null {
  if (change.type === 'step' && change.step.kind !== 'edit' && change.step.kind !== 'test') return { session: change.session, kind: change.step.kind }
  if (change.type === 'file' || (change.type === 'stepEnd' && change.step.kind === 'edit' && change.ok)) return { session: change.session, kind: 'edit' }
  if (change.type === 'stepEnd' && change.step.kind === 'test') return { session: change.session, kind: 'test', ok: change.ok }
  return null
}
