import { fakeState } from '@starminal/shared'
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

test('one zoom gesture changes one level', async ({ page }) => {
  await open(page)
  await bubble(page, 'product-api').click()
  await scene(page).getByRole('button', { name: 'products.ts', exact: true }).click()
  const path = page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')
  await expect(path).toHaveCount(3)
  const box = (await scene(page).boundingBox())!
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.7)
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 120)
  await expect(path).toHaveCount(2)
  await page.waitForTimeout(400)
  await expect(path).toHaveCount(2)
})

test('zooming in enters the bubble under the pointer, and does nothing over empty space', async ({ page }) => {
  await open(page)
  const path = page.getByRole('navigation', { name: 'Zoom level' }).getByRole('button')
  const name = (await bubble(page, 'product-api').boundingBox())!
  // The bubble is right above its name.
  await page.mouse.move(name.x + name.width / 2, name.y - 30)
  await page.waitForTimeout(300)
  await page.mouse.move(name.x + name.width / 2, name.y - 34)
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -120)
  await expect(path).toHaveText(['Multiverse', 'product-api'])
  await page.waitForTimeout(600)
  const box = (await scene(page).boundingBox())!
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.93)
  // Looks after every step, because the next news from a session would tidy up a wrong level.
  const levels = new Set<number>()
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -120); levels.add(await path.count()) }
  expect([...levels]).toEqual([2])
})

test('a test result bursts over its universe, also with less motion', async ({ page }) => {
  await open(page)
  await expect(scene(page).getByText(/^(PASS|TEST FAILED)!$/).first()).toBeVisible({ timeout: 25_000 })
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
