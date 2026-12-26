import type { Session, Status } from '@starminal/shared'

export type Filter = 'all' | 'working' | 'waiting' | 'done'
export type LayoutMode = 'web' | 'rings' | 'tower'
export const FILTERS: Filter[] = ['all', 'working', 'waiting', 'done']
export const LAYOUTS: LayoutMode[] = ['web', 'rings', 'tower']

/** Usage can arrive before the folder name does. */
export const nameOf = (s: Session) => s.name || s.id.slice(0, 8)
export const groupOf = (status: Status): Exclude<Filter, 'all'> => (status === 'closed' ? 'done' : status)
export const matches = (filter: Filter, s: Session) => filter === 'all' || groupOf(s.status) === filter
export const countFor = (filter: Filter, sessions: Session[]) => sessions.filter(s => matches(filter, s)).length

const RANK: Record<Status, number> = { waiting: 0, working: 1, done: 2, closed: 3 }

/** Who needs the user comes first, and the one that waited longest is on top. */
export function sortForList(sessions: Session[]): Session[] {
  return sessions.toSorted((a, b) => RANK[a.status] - RANK[b.status]
    || (a.status === 'waiting' ? a.statusAt - b.statusAt : a.status === 'working' ? a.startedAt - b.startedAt : b.statusAt - a.statusAt))
}
