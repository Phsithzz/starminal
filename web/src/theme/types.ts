import type { Session } from '@starminal/shared'
import type { Lang } from '../lib/i18n'
import type { Filter, LayoutMode } from '../lib/sessions'

/** All a theme gets. What happens between two states arrives through `onBeat` in lib/beat. */
export type ThemeProps = {
  sessions: Session[]
  selected: string | null
  file: string | null
  layout: LayoutMode
  filter: Filter
  lang: Lang
  onPick(id: string): void
  onFile(path: string): void
  onUp(): void
}
