import type { App, Found, Session } from '@starminal/shared'

/** The windows this page can bring to the front. */
export type Reach = { apps: App[]; go(session: string): Promise<Found> }

export const canGo = (session: Session, reach: Reach | null) => session.status !== 'closed' && !!reach?.apps.includes(session.app)

/** Anthropic's extension opens the tab that has this session. */
export const vscodeLink = (session: string) => `vscode://anthropic.claude-code/open?session=${encodeURIComponent(session)}`
