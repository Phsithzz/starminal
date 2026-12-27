import { create } from 'zustand'
import { EMPTY, expire, reduce } from '@starminal/shared'
import type { Change, State } from '@starminal/shared'
import { sendBeat } from '../lib/beat'
import type { Lang } from '../lib/i18n'
import { readSaved, save } from '../lib/saved'
import { LAYOUTS, type Filter, type LayoutMode } from '../lib/sessions'
import type { Link } from '../lib/link'
import type { Reach } from '../lib/reach'
import { beatOf } from './beats'

type AppState = {
  data: State
  link: Link
  /** Missing until a server says so. The demo never has one. */
  reach: Reach | null
  selected: string | null
  file: string | null
  /** Whether the code panel is open. */
  code: boolean
  filter: Filter
  lang: Lang
  layout: LayoutMode
  /** The session that just began to wait for the user. */
  alert: string | null

  load(data: State): void
  change(change: Change): void
  prune(now: number): void
  setLink(link: Link): void
  setReach(reach: Reach): void
  pick(id: string | null): void
  openFile(path: string | null): void
  showCode(code: boolean): void
  up(): void
  dismiss(): void
  setFilter(filter: Filter): void
  setLang(lang: Lang): void
  setLayout(layout: LayoutMode): void
}

export const createApp = () => create<AppState>()((set, get) => ({
  data: EMPTY,
  link: 'connecting',
  reach: null,
  selected: null,
  file: null,
  code: true,
  filter: 'all',
  lang: readSaved('lang', ['th', 'en'], 'en'),
  layout: readSaved('layout', LAYOUTS, 'web'),
  alert: null,

  load: data => set(s => settle(s, data)),
  change: change => {
    const before = statusOf(get().data, change.session)
    set(s => settle(s, reduce(s.data, change)))
    if (statusOf(get().data, change.session) === 'waiting' && before !== 'waiting') set({ alert: change.session })
    const beat = beatOf(change)
    if (beat) sendBeat(beat)
  },
  prune: now => {
    const data = expire(get().data, now)
    if (data !== get().data) set(s => settle(s, data))
  },
  setLink: link => set({ link }),
  setReach: reach => set({ reach }),
  pick: selected => set(s => ({ selected, file: null, alert: s.alert === selected ? null : s.alert })),
  openFile: file => set(file ? { file, code: true } : { file }),
  showCode: code => set({ code, file: null }),
  up: () => set(s => (s.file ? { file: null } : { selected: null })),
  dismiss: () => set({ alert: null }),
  setFilter: filter => set({ filter }),
  setLang: lang => { save('lang', lang); set({ lang }) },
  setLayout: layout => { save('layout', layout); set({ layout }) },
}))

const statusOf = (data: State, id: string) => data.sessions.find(s => s.id === id)?.status

/** Takes new data and lets go of anything selected that is no longer there. */
function settle(s: AppState, data: State): Partial<AppState> {
  const session = data.sessions.find(x => x.id === s.selected)
  return {
    data,
    selected: session ? s.selected : null,
    file: session?.files.some(f => f.path === s.file) ? s.file : null,
    alert: s.alert && statusOf(data, s.alert) === 'waiting' ? s.alert : null,
  }
}

export const useApp = createApp()
