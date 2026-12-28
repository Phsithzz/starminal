import { expect, test } from 'vitest'
import { fakeState, type Session } from '@starminal/shared'
import { canGo, linkTo } from '../src/lib/reach'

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
  expect(linkTo(session({ app: 'vscode', id: '9f1c-22' }))).toBe('vscode://anthropic.claude-code/open?session=9f1c-22')
  expect(linkTo(session({ app: 'vscode', id: 'a&b=c d' }))).toBe('vscode://anthropic.claude-code/open?session=a%26b%3Dc%20d')
})

test('the desktop app gets the id that it gave the session itself', () => {
  expect(linkTo(session({ app: 'desktop', id: '13f9', idInApp: 'local_af79-d2' }))).toBe('claude://code/continue?session=local_af79-d2')
})

test('without an id that the app takes there is no link, and the app only comes to the front', () => {
  // The app ignores such a link without a word, so the button would seem broken.
  for (const idInApp of [undefined, '', 'af79', 'cse_af79', 'local_a&b=c']) expect(linkTo(session({ app: 'desktop', idInApp }))).toBeNull()
  // The session went on in a terminal, and the app no longer has it.
  expect(linkTo(session({ app: 'terminal', idInApp: 'local_af79' }))).toBeNull()
})

test('a link is enough for a button, on systems where the server can bring no window to the front', () => {
  const linksOnly = { ...reach, apps: ['vscode'] as Session['app'][] }
  expect(canGo(session({ app: 'desktop', idInApp: 'local_af79' }), linksOnly)).toBe(true)
  expect(canGo(session({ app: 'desktop' }), linksOnly)).toBe(false)
  expect(canGo(session({ app: 'desktop', idInApp: 'local_af79', status: 'closed' }), linksOnly)).toBe(false)
  expect(canGo(session({ app: 'desktop', idInApp: 'local_af79' }), null)).toBe(false)
})
