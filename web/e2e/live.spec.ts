import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test as base, type Page } from '@playwright/test'
import type { Change, ChangeBody } from '@starminal/shared'
import { openHome, type Home } from '../../server/src/home'
import { serve, type Running } from '../../server/src/serve'

/** `programs` is what Claude Code would list, and `wished` the programs whose window somebody asked for. */
type Live = { url: string; home: Home; programs: { sessionId: string; pid: number }[]; wished: number[]; start(): Promise<Running>; pass(): Promise<string>; open(page: Page): Promise<unknown>; send(session: string, ...bodies: (ChangeBody & Partial<Change>)[]): Promise<void> }

/** The real server with the built page, on its own port and in its own folder. */
const test = base.extend<{ live: Live; page: Page }>({
  live: async ({}, use, info) => {
    const home = openHome(join(mkdtempSync(join(tmpdir(), 'starminal-')), 'home')), port = 48_000 + info.workerIndex * 20 + info.repeatEachIndex
    let running: Running | null = null
    const url = `http://127.0.0.1:${port}`
    const live: Live = {
      url, home, programs: [], wished: [],
      async start() {
        running = await serve({ home, port, version: '1.0.0', webDir: resolve(import.meta.dirname, '../dist'), list: async () => live.programs, front: async pid => { live.wished.push(pid); return pid === 22 ? 'front' : 'blinks' } })
        expect(running?.port).toBe(port)
        return running!
      },
      async pass() {
        const res = await fetch(url + '/api/pass', { method: 'POST', headers: { Authorization: `Bearer ${home.token}` } })
        return ((await res.json()) as { pass: string }).pass
      },
      open: async page => page.goto(`${url}/#pass=${await live.pass()}`),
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
    page.on('console', m => { if (m.type() === 'error' && !/ERR_CONNECTION|ERR_INCOMPLETE|status of 40[13]/.test(m.text())) problems.push(m.text()) })
    page.on('pageerror', e => problems.push(e.message))
    page.on('request', r => { if (!r.url().startsWith(live.url) && !/^(data|blob):/.test(r.url())) problems.push(`request to ${r.url()}`) })
    await use(page)
    expect(problems).toEqual([])
  },
})
const cards = (page: Page) => page.getByRole('complementary').getByRole('article')

test('real sessions show up, change and close while the page is open', async ({ page, live }) => {
  await live.send('food-finder', { type: 'start' }, { type: 'prompt', text: 'Search by budget' })
  await live.open(page)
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

test('a button leads to the window of exactly this session', async ({ page, live }) => {
  live.programs = [{ sessionId: 'food-finder', pid: 11 }, { sessionId: 'dorm-finder', pid: 22 }]
  for (const id of ['food-finder', 'dorm-finder', 'old-one']) await live.send(id, { type: 'prompt', text: 'x' })
  await live.send('old-one', { type: 'end' })
  await live.open(page)
  const card = (name: string) => cards(page).filter({ hasText: name }), go = (name: string) => card(name).getByRole('button', { name: 'Go to this session' })
  await expect(cards(page)).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Go to this session' })).toHaveCount(0)

  // A session that waits needs its window now, so its button is there without opening the card.
  await live.send('dorm-finder', { type: 'waiting' })
  await go('dorm-finder').click()
  await expect.poll(() => live.wished).toEqual([22])
  await expect(card('dorm-finder').getByRole('status')).toHaveCount(0)

  await card('food-finder').getByRole('button').first().click()
  await go('food-finder').click()
  await expect(card('food-finder').getByRole('status')).toContainText('flashing icon in the taskbar')
  expect(live.wished).toEqual([22, 11])

  await card('old-one').getByRole('button').first().click()
  await expect(card('old-one').getByRole('button')).toHaveCount(1)
})

test('a session in the desktop app has a link to itself', async ({ page, live }) => {
  await live.send('map', { app: 'desktop', idInApp: 'local_af79-d2', type: 'waiting' })
  await live.send('older', { app: 'desktop', type: 'waiting' })
  await live.open(page)
  const card = (name: string) => cards(page).filter({ hasText: name })
  await expect(card('map').getByRole('link', { name: 'Go to this session' })).toHaveAttribute('href', 'claude://code/continue?session=local_af79-d2')
  await expect(card('older').getByRole('button', { name: 'Go to this session' })).toBeVisible()
})

test('the key leaves the address, and a reload still works', async ({ page, live }) => {
  await live.send('food-finder', { type: 'prompt', text: 'x' })
  await live.open(page)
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
  await page.goto(`${live.url}/?again#pass=${'x'.repeat(43)}`)
  await expect(page.getByText('Type /starminal:open in Claude to open this page')).toBeVisible()
})

test('an address that somebody copied opens nothing a second time, but the own browser still gets in', async ({ page, live, browser }) => {
  await live.send('food-finder', { type: 'prompt', text: 'x' })
  const address = `${live.url}/#pass=${await live.pass()}`
  await page.goto(address)
  await expect(cards(page)).toHaveCount(1)
  const stranger = await (await browser.newContext()).newPage()
  await stranger.goto(address)
  await expect(stranger.getByText('Type /starminal:open in Claude to open this page')).toBeVisible()
  await expect(cards(stranger)).toHaveCount(0)
  await stranger.context().close()
  await page.goto('about:blank')
  await page.goto(address)
  await expect(cards(page)).toHaveCount(1)
})

test('an empty server says that there are no sessions yet', async ({ page, live }) => {
  await live.open(page)
  await expect(page.getByText('No sessions yet')).toBeVisible()
})

test('the page finds the server again after it was gone', async ({ page, live }) => {
  await live.send('food-finder', { type: 'prompt', text: 'Search by budget' })
  await live.open(page)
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
  await live.open(page)
  await expect(cards(page)).toContainText('Opened before Starminal')
  await expect(cards(page)).toContainText('Type /reload-plugins in it, or restart it')
  await expect(cards(page)).not.toContainText('unknown')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: 'test-results/old-session-phone.png' })
})

test('inside a planet without files the page says why there are none', async ({ page, live }) => {
  await live.send('old-session', { type: 'seen', status: 'working', startedAt: Date.now() - 60_000 })
  await live.send('new-session', { type: 'prompt', text: 'Fix the map' })
  await live.open(page)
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
  await live.open(page)
  await expect(page.getByRole('region', { name: /3D/ }).getByRole('button', { name: 'food-finder' })).toBeVisible()

  for (const [ok, words] of [[true, 'PASS!'], [false, 'TEST FAILED!']] as const) {
    // Results that come while the scene is still starting do not burst, so a slow computer gets another one.
    await expect(async () => {
      await live.send('food-finder', { type: 'stepEnd', ok, step: { kind: 'test', target: 'npm test' } })
      await expect(page.locator('html')).toHaveAttribute('data-burst', words, { timeout: 4000 })
    }).toPass({ timeout: 30_000 })
  }
})

const LONG = `## All done

**Two** files changed, see [the page](https://example.com/x) and [store.ts](web/src/store.ts).

| File | Lines |
| --- | --- |
| store.ts | 12 |

\`\`\`ts
const answer = 42
\`\`\`

![a picture](https://example.com/a.png) <img src="https://example.com/b.png">

${'One more line to read.\n\n'.repeat(60)}The very end`

test('the last words open over the whole screen, and stay there while the session goes on', async ({ page, live }) => {
  await live.send('writer', { type: 'prompt', text: 'x' }, { type: 'says', text: LONG }, { type: 'turnEnd' })
  await live.open(page)
  await cards(page).getByRole('button').click()
  await page.getByRole('button', { name: 'Read the message on the whole screen' }).click()

  const big = page.getByRole('dialog', { name: 'Finished' })
  await expect(big.getByRole('heading', { name: 'All done' })).toBeVisible()
  await expect(big.getByRole('cell', { name: 'store.ts' })).toBeVisible()
  await expect(big.locator('pre').getByText('42')).toHaveCSS('color', 'rgb(190, 132, 255)')
  await expect(big.getByRole('link')).toHaveText(['the page'])
  await expect(big.getByRole('img')).toHaveCount(0)
  const [w, h] = await big.evaluate(e => [e.clientWidth / innerWidth, e.clientHeight / innerHeight])
  expect(Math.min(w!, h!)).toBeGreaterThan(0.85)
  await big.getByText('The very end').scrollIntoViewIfNeeded()
  await expect(big.getByText('The very end')).toBeInViewport()

  await live.send('writer', { type: 'prompt', text: 'the next task' })
  await expect(page.getByText('the next task')).toBeAttached()
  await expect(big.getByText('The very end')).toBeVisible()

  // Escape closes only this page, also after a click on its text.
  await big.getByText('The very end').click()
  await page.keyboard.press('Escape')
  await expect(big).toBeHidden()
  await expect(page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')).toHaveText(['Multiverse', 'writer'])
})

test('code opens over the whole screen with every line, and stays at its file', async ({ page, live }) => {
  const file = (path: string, count: number) => ({ type: 'file' as const, file: { path, added: count, removed: 0, at: Date.now(), patch: Array.from({ length: count }, (_, i) => ({ sign: '+' as const, text: `const ${path[0]}${i + 1} = ${i}` })) } })
  await live.send('coder', { type: 'prompt', text: 'x' }, file('a.ts', 3), file('b.ts', 90))
  await live.open(page)
  await cards(page).getByRole('button').click()
  await expect(page.getByText('const b9 =')).toBeHidden()
  await page.getByRole('button', { name: 'Read the code on the whole screen' }).click()

  const big = page.getByRole('dialog', { name: 'b.ts' })
  await big.getByText('const b90 =').scrollIntoViewIfNeeded()
  await expect(big.getByText('const b90 =')).toBeInViewport()
  await live.send('coder', file('c.ts', 2))
  await expect(big.getByText('File 2/3')).toBeVisible()
  await expect(big.getByText('const b90 =')).toBeVisible()

  await big.getByRole('button', { name: 'Previous' }).click()
  const first = page.getByRole('dialog', { name: 'a.ts' })
  await expect(first.getByText('const a3 =')).toBeVisible()
  await first.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')).toHaveText(['Multiverse', 'coder'])
})

test('with many files, a list in the panel and tabs over the whole screen lead to each of them', async ({ page, live }) => {
  const file = (path: string) => ({ type: 'file' as const, file: { path, added: 60, removed: 2, at: Date.now(), patch: Array.from({ length: 60 }, (_, i) => ({ sign: '+' as const, text: `${path} line ${i + 1}` })) } })
  await live.send('busy', { type: 'prompt', text: 'x' }, ...Array.from({ length: 21 }, (_, i) => file(`src/part${i + 1}.txt`)), file('README.md'), file('plugin/README.md'))
  await live.open(page)
  await cards(page).getByRole('button').click()

  await page.getByRole('button', { name: 'File 20/20' }).click()
  const list = page.getByRole('navigation', { name: 'Files' })
  await expect(list.getByRole('button')).toHaveCount(20)
  await expect(list.getByRole('button').first()).toHaveText('plugin/README.md+60 −2')
  await expect(list.getByText('3 older files are not kept')).toBeAttached()
  await expect(page.getByText('+ plugin/README.md line 1', { exact: true })).toBeHidden()
  await list.getByRole('button', { name: 'part4.txt' }).click()
  await expect(list).toBeHidden()
  await expect(page.getByText('+ src/part4.txt line 1', { exact: true })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')).toHaveText(['Multiverse', 'busy', 'part4.txt'])

  await page.getByRole('button', { name: 'Read the code on the whole screen' }).click()
  const big = page.getByRole('dialog'), tabs = big.getByRole('navigation', { name: 'Files' }).getByRole('button')
  await expect(tabs).toHaveCount(20)
  await expect(big.locator('[aria-current=true]')).toHaveText('part4.txt')
  await big.getByText('+ src/part4.txt line 60', { exact: true }).scrollIntoViewIfNeeded()
  await tabs.filter({ hasText: 'plugin/README.md' }).click()
  // The next file starts at its first line, and its tab is in view.
  await expect(big.getByText('+ plugin/README.md line 1', { exact: true })).toBeInViewport()
  await expect(big.locator('[aria-current=true]')).toHaveText('plugin/README.md')
  await big.getByRole('button', { name: 'Previous' }).click()
  await expect(big.locator('[aria-current=true]')).toHaveText('README.md')
  await expect(big.locator('[aria-current=true]')).toBeInViewport({ ratio: 0.9 })
})

for (const width of [1280, 1000]) test(`the names beside the tower stay inside the scene, ${width} px wide`, async ({ page, live }) => {
  await page.setViewportSize({ width, height: 585 })
  const target = 'git status -sb | head -2; git checkout -q -b file-tabs; python scripts/very-long-command.py --with --many --words'
  for (const name of ['secret-plan', 'desktop-check', 'a-project-with-a-long-name']) await live.send(name, { type: 'prompt', text: 'x' }, { type: 'step', step: { kind: 'run', target } })
  await live.open(page)
  await page.getByRole('button', { name: 'Tower' }).click()
  const scene = page.getByRole('region', { name: /3D/ }), edge = (await scene.boundingBox())!
  for (const name of ['secret-plan', 'desktop-check', 'a-project-with-a-long-name']) {
    const label = scene.getByRole('button', { name })
    await expect(async () => {
      const box = (await label.boundingBox())!
      expect(box.x + box.width).toBeLessThan(edge.x + edge.width)
      // At least as wide as on a phone.
      expect(box.width).toBeGreaterThanOrEqual(152)
    }).toPass({ timeout: 10_000 })
  }
})
