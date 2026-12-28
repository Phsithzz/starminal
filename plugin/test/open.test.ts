import { expect, test, vi } from 'vitest'
import { serve } from '../../server/src/serve'
import { browserCommands, openPage, passWith } from '../src/open'
import { home, port } from './world'

const PASS = 'p'.repeat(43)
const parts = (more: object = {}) => ({ getPass: vi.fn(async (_: number) => PASS as string | null), start: vi.fn(async () => 47700 as number | null), browse: vi.fn(async (_: string) => true), ...more })

test('opens the page with a pass, and never says the pass', async () => {
  const p = parts()
  const words = await openPage(p)
  expect(p.getPass).toHaveBeenCalledWith(47700)
  expect(p.browse).toHaveBeenCalledWith(`http://127.0.0.1:47700/#pass=${PASS}`)
  expect(words).toBe('Starminal is open in your browser.')
})

test('says so when the server or the browser does not start', async () => {
  expect(await openPage(parts({ start: async () => null }))).toMatch(/could not start/)
  expect(await openPage(parts({ getPass: async () => null }))).toMatch(/could not start/)
  const words = await openPage(parts({ browse: async () => false }))
  expect(words).toMatch(/could not open a browser/)
  expect(words).not.toContain(PASS)
})

test('the server gives a pass to who has the key, and to nobody else', async () => {
  const running = (await serve({ home, port, version: '1.0.0' }))!
  const pass = await passWith(home.token)(running.port)
  expect(pass).toMatch(/^[\w-]{43}$/)
  expect(pass).not.toBe(home.token)
  expect(await passWith('x'.repeat(43))(running.port)).toBeNull()
  await running.stop()
  expect(await passWith(home.token)(running.port)).toBeNull()
})

test('each system opens the address without a shell', () => {
  const url = 'http://127.0.0.1:47700/#pass=p'
  expect(browserCommands('win32', url)).toEqual([{ command: 'rundll32', args: ['url.dll,FileProtocolHandler', url] }])
  expect(browserCommands('linux', url)).toEqual([{ command: 'xdg-open', args: [url] }])
  // Every user of a Mac sees how the others started their programs, so the first way keeps the address out of that.
  expect(browserCommands('darwin', url)).toEqual([{ command: 'osascript', args: ['-'], input: `open location "${url}"` }, { command: 'open', args: [url] }])
})
