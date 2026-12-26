import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test as base, type Page } from '@playwright/test'
import type { ChangeBody } from '@starminal/shared'
import { openHome, type Home } from '../../server/src/home'
import { serve, type Running } from '../../server/src/serve'

type Live = { url: string; home: Home; start(): Promise<Running>; send(session: string, ...bodies: ChangeBody[]): Promise<void> }

/** The real server with the built page, on its own port and in its own folder. */
const test = base.extend<{ live: Live; page: Page }>({
  live: async ({}, use, info) => {
    const home = openHome(join(mkdtempSync(join(tmpdir(), 'starminal-')), 'home')), port = 48_000 + info.workerIndex * 20 + info.repeatEachIndex
    let running: Running | null = null
    const url = `http://127.0.0.1:${port}`
    const live: Live = {
      url, home,
      async start() {
        running = await serve({ home, port, version: '1.0.0', webDir: resolve(import.meta.dirname, '../dist') })
        expect(running?.port).toBe(port)
        return running!
      },
      async send(session, ...bodies) {
        const at = Date.now()
        const res = await fetch(url + '/api/changes', {
          method: 'POST', headers: { Authorization: `Bearer ${home.token}` },
          body: JSON.stringify(bodies.map((b, i) => ({ session, at: at + i, name: session, app: 'terminal', ...b }))),
        })
        expect(res.status).toBe(204)
      },
    }
    await live.start()
    await use(live)
    await running!.stop()
  },
  page: async ({ page, live }, use) => {
    const problems: string[] = []
    // Chrome itself reports a server that is gone and a key that is refused.
    page.on('console', m => { if (m.type() === 'error' && !/ERR_CONNECTION|ERR_INCOMPLETE|status of 401/.test(m.text())) problems.push(m.text()) })
    page.on('pageerror', e => problems.push(e.message))
    page.on('request', r => { if (!r.url().startsWith(live.url) && !/^(data|blob):/.test(r.url())) problems.push(`request to ${r.url()}`) })
    await use(page)
    expect(problems).toEqual([])
  },
})
const cards = (page: Page) => page.getByRole('complementary').getByRole('article')

test('real sessions show up, change and close while the page is open', async ({ page, live }) => {
  await live.send('food-finder', { type: 'start' }, { type: 'prompt', text: 'Search by budget' })
  await page.goto(`${live.url}/#key=${live.home.token}`)
  await expect(cards(page)).toHaveCount(1)
  await expect(cards(page)).toContainText('Search by budget')
  await expect(page.getByRole('status').first()).toHaveText('Every AI session on one page')
  await expect(page.getByRole('region', { name: /3D/ }).getByRole('button', { name: 'food-finder' })).toBeVisible()

  await live.send('dorm-finder', { type: 'prompt', text: 'Put the map on the first page' }, { type: 'ask', ask: { kind: 'permission', text: 'npm install leaflet', tool: 'Bash' } }, { type: 'waiting' })
  await expect(cards(page)).toHaveCount(2)
  await expect(cards(page).first()).toContainText('Asks to use: npm install leaflet')
  await expect(page).toHaveTitle('(1 waiting) Starminal')

  await live.send('dorm-finder', { type: 'end' })
  await expect(page).toHaveTitle('Starminal')
})

test('the key leaves the address, and a reload still works', async ({ page, live }) => {
  await live.send('food-finder', { type: 'prompt', text: 'x' })
  await page.goto(`${live.url}/#key=${live.home.token}`)
  await expect(cards(page)).toHaveCount(1)
  expect(page.url()).toBe(live.url + '/')
  await page.reload()
  await expect(cards(page)).toHaveCount(1)
})

test('without the key the page says how to open it, and shows no made-up sessions', async ({ page, live }) => {
  await live.send('food-finder', { type: 'prompt', text: 'Search by budget' })
  await page.goto(live.url)
  await expect(page.getByText('Type /starminal:open in Claude to open this page')).toBeVisible()
  await expect(cards(page)).toHaveCount(0)
  await page.screenshot({ path: 'test-results/locked.png' })
  await page.goto(`${live.url}/?again#key=${'x'.repeat(43)}`)
  await expect(page.getByText('Type /starminal:open in Claude to open this page')).toBeVisible()
})

test('an empty server says that there are no sessions yet', async ({ page, live }) => {
  await page.goto(`${live.url}/#key=${live.home.token}`)
  await expect(page.getByText('No sessions yet')).toBeVisible()
})

test('the page finds the server again after it was gone', async ({ page, live }) => {
  await live.send('food-finder', { type: 'prompt', text: 'Search by budget' })
  await page.goto(`${live.url}/#key=${live.home.token}`)
  await expect(cards(page)).toHaveCount(1)
  await fetch(live.url + '/api/quit', { method: 'POST', headers: { Authorization: `Bearer ${live.home.token}` } })
  await expect(page.getByText('Connection lost, trying again')).toBeVisible()
  await expect(cards(page)).toHaveCount(1)
  await live.start()
  await live.send('dorm-finder', { type: 'prompt', text: 'y' })
  await expect(cards(page)).toHaveCount(2)
})

test('a session from before Starminal says how to see more, also on a phone', async ({ page, live }) => {
  await live.send('old-session', { type: 'seen', status: 'working', startedAt: Date.now() - 60_000 })
  await page.setViewportSize({ width: 378, height: 800 })
  await page.goto(`${live.url}/#key=${live.home.token}`)
  await expect(cards(page)).toContainText('Opened before Starminal')
  await expect(cards(page)).toContainText('Type /reload-plugins in it, or restart it')
  await expect(cards(page)).not.toContainText('unknown')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: 'test-results/old-session-phone.png' })
})

test('inside a planet without files the page says why there are none', async ({ page, live }) => {
  await live.send('old-session', { type: 'seen', status: 'working', startedAt: Date.now() - 60_000 })
  await live.send('new-session', { type: 'prompt', text: 'Fix the map' })
  await page.goto(`${live.url}/#key=${live.home.token}`)
  await cards(page).filter({ hasText: 'old-session' }).getByRole('button').click()
  await expect(page.getByText('open before Starminal, so its files are not here')).toBeVisible()
  await cards(page).filter({ hasText: 'new-session' }).getByRole('button').click()
  await expect(page.getByText('No files changed yet')).toBeVisible()

  await live.send('new-session', { type: 'file', file: { path: 'src/map.ts', added: 1, removed: 0, at: Date.now(), patch: [{ sign: '+', text: 'const map = 1' }] } })
  await expect(page.getByText('const map = 1')).toBeVisible()
  await expect(page.getByText('Click a file name to look closer')).toBeVisible()
})

test('a test result bursts over its universe, also with less motion', async ({ page, live }) => {
  // A burst is short, so the page itself keeps watch.
  await page.addInitScript(() => new MutationObserver(() => {
    const seen = document.querySelector('section')?.textContent?.match(/PASS!|TEST FAILED!/)?.[0]
    if (seen) document.documentElement.dataset.burst = seen
  }).observe(document, { childList: true, subtree: true }))
  await live.send('food-finder', { type: 'prompt', text: 'x' })
  await page.goto(`${live.url}/#key=${live.home.token}`)
  await expect(page.getByRole('region', { name: /3D/ }).getByRole('button', { name: 'food-finder' })).toBeVisible()

  for (const [ok, words] of [[true, 'PASS!'], [false, 'TEST FAILED!']] as const) {
    // Results that come while the scene is still starting do not burst, so a slow computer gets another one.
    await expect(async () => {
      await live.send('food-finder', { type: 'stepEnd', ok, step: { kind: 'test', target: 'npm test' } })
      await expect(page.locator('html')).toHaveAttribute('data-burst', words, { timeout: 4000 })
    }).toPass({ timeout: 30_000 })
  }
})
