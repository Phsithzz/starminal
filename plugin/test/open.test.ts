import { expect, test, vi } from 'vitest'
import { browserCommand, openPage } from '../src/open'

const KEY = 'k'.repeat(43)
const parts = (more: object = {}) => ({ key: KEY, start: vi.fn(async () => 47700 as number | null), browse: vi.fn(async (_: string) => true), ...more })

test('opens the page with the key, and never says the key', async () => {
  const p = parts()
  const words = await openPage(p)
  expect(p.browse).toHaveBeenCalledWith(`http://127.0.0.1:47700/#key=${KEY}`)
  expect(words).toBe('Starminal is open in your browser.')
})

test('says so when the server or the browser does not start', async () => {
  expect(await openPage(parts({ start: async () => null }))).toMatch(/could not start/)
  const words = await openPage(parts({ browse: async () => false }))
  expect(words).toMatch(/could not open a browser/)
  expect(words).not.toContain(KEY)
})

test('each system opens the address without a shell', () => {
  const url = 'http://127.0.0.1:47700/#key=k'
  expect(browserCommand('win32', url)).toEqual(['rundll32', ['url.dll,FileProtocolHandler', url]])
  expect(browserCommand('darwin', url)).toEqual(['open', [url]])
  expect(browserCommand('linux', url)).toEqual(['xdg-open', [url]])
})
