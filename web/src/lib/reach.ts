import type { App, Found, Session } from '@starminal/shared'

/** The windows this page can bring to the front. */
export type Reach = { apps: App[]; go(session: string): Promise<Found> }

export const canGo = (session: Session, reach: Reach | null) => session.status !== 'closed' && !!reach && (reach.apps.includes(session.app) || linkTo(session) !== null)

/** The link that opens this session in its own app. Without one, only the server can look for the window. */
export function linkTo({ app, id, idInApp }: Session): string | null {
  // Anthropic's extension opens the tab that has this session.
  if (app === 'vscode') return `vscode://anthropic.claude-code/open?session=${encodeURIComponent(id)}`
  // The desktop app goes to the window or the pane that has it. It ignores any other form of id without a word.
  if (app === 'desktop' && /^local_[A-Za-z0-9-]{1,64}$/.test(idInApp ?? '')) return `claude://code/continue?session=${idInApp}`
  return null
}
