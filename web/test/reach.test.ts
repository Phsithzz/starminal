import { expect, test } from 'vitest'
import { fakeState, type Session } from '@starminal/shared'
import { canGo, vscodeLink } from '../src/lib/reach'

const session = (more: Partial<Session>): Session => ({ ...fakeState(0).sessions[0]!, status: 'working', app: 'terminal', ...more })
const reach = { apps: ['terminal', 'vscode'] as Session['app'][], go: async () => 'front' as const }

test('the button is there for open sessions in an app that can be reached', () => {
  expect(canGo(session({}), reach)).toBe(true)
  expect(canGo(session({ status: 'waiting', app: 'vscode' }), reach)).toBe(true)
  expect(canGo(session({ status: 'closed' }), reach)).toBe(false)
  expect(canGo(session({ app: 'headless' }), reach)).toBe(false)
  // The demo has no server, so there is nowhere to go.
  expect(canGo(session({}), null)).toBe(false)
})

test('VS Code gets the session in its own kind of link', () => {
  expect(vscodeLink('9f1c-22')).toBe('vscode://anthropic.claude-code/open?session=9f1c-22')
  expect(vscodeLink('a&b=c d')).toBe('vscode://anthropic.claude-code/open?session=a%26b%3Dc%20d')
})
