import { fakeState } from '@starminal/shared'
import { DISCORD } from '../src/lib/links'
import { expect, test as base, type Page } from '@playwright/test'

/** Every test also fails on an error in the console and on any request that leaves this computer. */
const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const problems: string[] = []
    page.on('console', m => { if (m.type() === 'error') problems.push(m.text()) })
    page.on('pageerror', e => problems.push(e.message))
    page.on('request', r => { if (!/^(http:\/\/127\.0\.0\.1:5181\/|data:|blob:)/.test(r.url())) problems.push(`request to ${r.url()}`) })
    await use(page)
    expect(problems).toEqual([])
  },
})

const THAI = /[\u0E00-\u0E7F]/
const scene = (page: Page) => page.getByRole('region', { name: /3D/ })
const cards = (page: Page) => page.getByRole('complementary').getByRole('article')
/** A name in the 3D scene. It only appears after the scene has loaded. */
const bubble = (page: Page, name: string) => scene(page).getByRole('button', { name })

const open = async (page: Page, lang: 'th' | 'en' = 'en') => {
  await page.addInitScript(l => localStorage.setItem('starminal.lang', l), lang)
  await page.goto('/')
}

test('English and Thai both use the fonts that come with the page', async ({ page }) => {
  await open(page, 'th')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const loaded = () => page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')))
  for (const family of ['Bangers', 'Kanit Thai', 'Playpen Sans', 'Mali Thai', 'JetBrains Mono']) await expect.poll(loaded).toContain(family)
})

test('a first visit is in English, and a choice of Thai stays after a reload', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByText('Weekly limit')).toBeVisible()
  await page.getByRole('button', { name: 'TH', exact: true }).click()
  await page.reload()
  await expect(page.getByText('โควตารายสัปดาห์')).toBeVisible()
})

test('shows every session in the list and in the scene', async ({ page }) => {
  await open(page)
  await expect(cards(page)).toHaveCount(8)
  await expect(bubble(page, 'product-api')).toBeVisible()
  await expect(page).toHaveTitle(/waiting\) Starminal/)
})

test('goes in to a session and a file, and out again', async ({ page }) => {
  await open(page)
  const path = page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')
  await bubble(page, 'product-api').click()
  await expect(path).toHaveText(['Multiverse', 'product-api'])
  await scene(page).getByRole('button', { name: 'products.ts', exact: true }).click()
  await expect(path).toHaveText(['Multiverse', 'product-api', 'products.ts'])
  await page.keyboard.press('Escape')
  await expect(path).toHaveText(['Multiverse', 'product-api'])
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await expect(path).toHaveText(['Multiverse'])
})

test('the code can be closed and opened again', async ({ page }) => {
  await open(page)
  const path = page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')
  await bubble(page, 'product-api').click()
  // Any code will do: the sample session goes on to its next file while this test runs.
  const code = scene(page).locator('pre')
  await expect(code).toBeVisible()
  await page.getByRole('button', { name: 'Close the code' }).click()
  await expect(code).toBeHidden()
  await expect(path).toHaveText(['Multiverse', 'product-api'])
  await page.getByRole('button', { name: 'Show code' }).click()
  await expect(code).toBeVisible()

  await page.getByRole('button', { name: 'Close the code' }).click()
  await scene(page).getByRole('button', { name: 'products.ts', exact: true }).click()
  await expect(code).toContainText('repo.page(cursor, 50)')
})

test('code has the colors of the terminal', async ({ page }) => {
  await open(page)
  await bubble(page, 'product-api').click()
  await scene(page).getByRole('button', { name: 'cache.ts', exact: true }).click()
  const line = scene(page).locator('pre > span', { hasText: 'export const cache' })
  await expect(line).toHaveCSS('background-color', 'rgb(0, 27, 41)')
  await expect(line.getByText('export', { exact: true })).toHaveCSS('color', 'rgb(249, 38, 114)')
  await expect(line.getByText('const', { exact: true })).toHaveCSS('color', 'rgb(102, 217, 239)')
})

/** One turn of the wheel at a point, `late` ms after the page was too busy to look. */
const zoom = (page: Page, x: number, y: number, deltaY: number, late = 0) => page.evaluate(async o => {
  const target = document.elementFromPoint(o.x, o.y)!
  const steps = Array.from({ length: 12 }, () => new WheelEvent('wheel', { deltaY: o.deltaY, clientX: o.x, clientY: o.y, bubbles: true, cancelable: true }))
  for (const [i, step] of steps.entries()) {
    if (i === 6 && o.late) await new Promise(r => setTimeout(r, o.late))
    target.dispatchEvent(step)
  }
}, { x, y, deltaY, late })

test('one zoom gesture changes one level, also when the page is too busy to keep up', async ({ page }) => {
  await open(page)
  await bubble(page, 'product-api').click()
  await scene(page).getByRole('button', { name: 'products.ts', exact: true }).click()
  const path = page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')
  await expect(path).toHaveCount(3)
  const box = (await scene(page).boundingBox())!
  await zoom(page, box.x + box.width * 0.3, box.y + box.height * 0.7, 120, 500)
  await expect(path).toHaveText(['Multiverse', 'product-api'])
})

test('zooming in enters the bubble under the pointer, and does nothing over empty space', async ({ page }) => {
  await open(page)
  const path = page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')
  const name = (await bubble(page, 'product-api').boundingBox())!
  // The bubble is right above its name.
  const x = name.x + name.width / 2, y = name.y - 30
  await page.mouse.move(x, y - 4)
  await page.waitForTimeout(300)
  await page.mouse.move(x, y)
  await zoom(page, x, y, -120)
  await expect(path).toHaveText(['Multiverse', 'product-api'])
  await page.waitForTimeout(600)
  const box = (await scene(page).boundingBox())!
  const wrong = page.evaluate(() => new Promise<string[]>(done => {
    const nav = document.querySelector('nav')!, seen: string[] = []
    new MutationObserver(() => seen.push(nav.textContent!)).observe(nav, { childList: true, subtree: true, characterData: true })
    setTimeout(() => done(seen), 1200)
  }))
  await zoom(page, box.x + box.width * 0.35, box.y + box.height * 0.93, -120)
  expect(await wrong).toEqual([])
})

test('English has no Thai left, except what the user wrote', async ({ page }) => {
  await open(page, 'th')
  await expect(page.locator('html')).toHaveAttribute('lang', 'th')
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await bubble(page, 'product-api').click()
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeVisible()
  const texts = await page.evaluate(() => [
    document.body.innerText,
    ...[...document.querySelectorAll('[aria-label],[title]')].map(e => `${e.getAttribute('aria-label')} ${e.getAttribute('title')}`),
  ].join('\n'))
  const written = JSON.stringify(fakeState(0)).replace(/\s+/g, '')
  const left = texts.split('\n').filter(line => THAI.test(line))
    .flatMap(line => line.match(/[\u0E00-\u0E7F]+/g)!).filter(word => !written.includes(word))
  expect(left).toEqual([])
})

test('the filter hides the other sessions and the choice of layout stays after a reload', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Tower' }).click()
  await page.getByRole('button', { name: /^Done/ }).click()
  await expect(cards(page)).toHaveCount(2)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Tower' })).toHaveAttribute('aria-pressed', 'true')
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 378, height: 800 } })
  test('nothing scrolls sideways, and the scene stays in view after a tap on a bubble', async ({ page }) => {
    await open(page)
    await bubble(page, 'dorm-finder').click()
    await expect(page.getByRole('button', { name: 'Zoom out' })).toBeInViewport()
    await page.waitForTimeout(700)
    await expect(page.getByRole('button', { name: 'Zoom out' })).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
})

test('without WebGL the page says so and the list still works', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  await open(page)
  await expect(page.getByText('The 3D view could not load. The list still works.')).toBeVisible()
  await cards(page).filter({ hasText: 'product-api' }).getByRole('button').click()
  await expect(page.getByText('src/repo/products.sql').first()).toBeVisible()
})

for (const width of [1280, 870, 378]) test(`the Discord button stands beside the languages and opens the invite in a new tab, ${width} px wide`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 })
  await open(page)
  const link = page.getByRole('link', { name: 'Discord' }), english = page.getByRole('button', { name: 'EN', exact: true })
  await expect(link).toHaveAttribute('href', DISCORD)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noreferrer')
  const [a, b, title] = [(await link.boundingBox())!, (await english.boundingBox())!, (await page.getByRole('heading', { level: 1 }).boundingBox())!]
  expect(Math.min(a.width, a.height)).toBeGreaterThanOrEqual(44)
  expect(a.x + a.width).toBeLessThanOrEqual(b.x)
  expect(b.x + b.width).toBeLessThanOrEqual(width)
  expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))).toBeLessThan(3)
  // One row with the title, also on a phone.
  expect(a.y).toBeLessThan(title.y + title.height)
})

for (const width of [862, 900, 940, 1280]) test(`the crumb and the layout buttons share the top of the scene in Thai, ${width} px wide`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 })
  await open(page, 'th')
  const crumb = page.getByRole('button', { name: 'พหุจักรวาล' }), first = page.getByRole('button', { name: 'ใยจักรวาล' })
  await expect(first).toBeVisible()
  const [a, b] = [await crumb.isVisible() ? await crumb.boundingBox() : null, (await first.boundingBox())!]
  // Without room for both the crumb goes away: before a session is picked it leads nowhere.
  if (width > 930) expect(a).not.toBeNull()
  if (a) expect(b.x - (a.x + a.width)).toBeGreaterThanOrEqual(12)
})
