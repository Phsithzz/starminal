// Takes the pictures of the README, and the one that a shared link to the demo shows, from the sample sessions: `npm run build`, then `npm run pictures`.
// The page gets a clock that only moves between two frames, so the GIF is smooth on a slow computer too.
import { spawn } from 'node:child_process'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import gifenc from 'gifenc'
import { PNG } from 'pngjs'

const ROOT = resolve(import.meta.dirname, '..'), WEB = join(ROOT, 'web'), OUT = join(ROOT, 'docs'), PORT = 5190
const { chromium } = createRequire(join(WEB, 'package.json'))('@playwright/test')
const { GIFEncoder, applyPalette, quantize } = gifenc

const FRAME = 100

const vite = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: WEB })
await new Promise((done, fail) => {
  vite.stdout.on('data', d => String(d).includes(PORT) && done())
  vite.on('exit', () => fail(new Error('The page did not start. Run `npm run build` first.')))
})
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  mkdirSync(OUT, { recursive: true })
  const still = await open({ width: 1280, height: 720 }, 1.5)
  await still.clock.runFor(17_000)
  await still.screenshot({ path: join(OUT, 'starminal.jpg'), type: 'jpeg', quality: 88 })
  await still.context().close()
  await card()
  await film()
} finally {
  await browser.close()
  vite.kill()
}
for (const f of ['starminal.jpg', 'preview.jpg', 'starminal.gif']) console.log(f, `${(statSync(join(OUT, f)).size / 1e6).toFixed(1)} MB`)

async function open(viewport, deviceScaleFactor) {
  const context = await browser.newContext({ viewport, deviceScaleFactor }), page = await context.newPage()
  await page.clock.install()
  await page.goto(`http://127.0.0.1:${PORT}/`)
  // The 3D scene comes later than the page, and time stands still until then.
  await page.waitForFunction(() => document.querySelector('canvas'))
  await page.clock.runFor(500)
  await page.waitForTimeout(1500)
  return page
}

/** People see it small, between other posts: the name, one sentence and the bubbles, without the list. */
async function card() {
  const page = await open({ width: 1200, height: 630 }, 1)
  await page.addStyleTag({ content: `
    header, aside, main nav, main nav ~ div, main p, [role=status], [role=alert] { display: none !important }
    body { background: var(--color-ink) }
    main { display: block !important } main > section { position: fixed !important; inset: 0 0 0 auto; width: 712px; height: 100% !important; mask-image: linear-gradient(90deg, transparent, #000 50px) }
    #card { position: fixed; inset: 0; z-index: 50; pointer-events: none; display: flex; flex-direction: column; padding: 112px 0 0 60px }
    #card b { font: 400 124px/1 var(--font-hero); color: var(--color-paper); -webkit-text-stroke: 3px #000; paint-order: stroke; text-shadow: 7px 7px 0 var(--color-brand) }
    #card span { font: 600 37px/1.35 var(--font-sans); color: var(--color-paper); margin-top: 22px }` })
  await page.evaluate(() => {
    const over = document.createElement('div')
    over.id = 'card'
    over.innerHTML = '<b>Starminal</b><span>Every AI coding session,<br>live on one page</span>'
    document.body.append(over)
  })
  await page.clock.runFor(21_000)
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(OUT, 'preview.jpg'), type: 'jpeg', quality: 88 })
  await page.context().close()
}

async function film() {
  const page = await open({ width: 1120, height: 630 }, 0.75), frames = [], mouse = { x: 760, y: 420 }
  await page.clock.runFor(15_500)
  await page.evaluate(() => {
    const arrow = document.createElement('div')
    arrow.id = 'arrow'
    arrow.innerHTML = '<svg viewBox="0 0 24 24" width="34"><path d="M5 2v18l5-5 3 7 3-1-3-7h7z" fill="#fff" stroke="#000" stroke-width="1.6"/></svg>'
    arrow.style.cssText = 'position:fixed;inset:0 auto auto 0;margin:0;border:0;padding:0;background:none;overflow:visible;pointer-events:none;z-index:99'
    // A popover stands above the whole-screen page too.
    arrow.popover = 'manual'
    document.body.append(arrow)
    arrow.showPopover()
  })
  const point = async () => {
    await page.mouse.move(mouse.x, mouse.y)
    await page.evaluate(([x, y]) => {
      const arrow = document.getElementById('arrow')
      arrow.style.transform = `translate(${x - 6}px,${y - 2}px)`
      arrow.hidePopover(); arrow.showPopover()
    }, [mouse.x, mouse.y])
  }
  const play = async ms => {
    for (let t = 0; t < ms; t += FRAME) {
      await page.clock.runFor(FRAME)
      frames.push(await page.screenshot({ type: 'png' }))
    }
  }
  const click = async target => {
    // A click waits for real time, which would show as a jump, so the mouse goes there by hand.
    const box = await target.boundingBox({ timeout: 5000 }), from = { ...mouse }, to = { x: box.x + Math.min(box.width / 2, 90), y: box.y + box.height / 2 }
    for (let i = 1; i <= 6; i++) {
      const k = (1 - Math.cos((i / 6) * Math.PI)) / 2
      Object.assign(mouse, { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k })
      await point()
      await play(FRAME)
    }
    await page.mouse.click(mouse.x, mouse.y)
  }
  const scene = page.getByRole('region', { name: /3D/ })
  await point()
  await play(1800)
  await click(scene.getByRole('button', { name: 'food-finder' }).last())
  await play(2400)
  await click(page.getByRole('button', { name: 'Read the code on the whole screen' }))
  await play(1600)
  await click(page.getByRole('dialog').getByRole('navigation').getByRole('button').first())
  await play(700)
  await click(page.getByRole('dialog').getByRole('button', { name: 'Close' }))
  await play(500)
  await click(page.getByRole('button', { name: 'Zoom out' }))
  await play(700)
  if (await page.getByRole('button', { name: 'Zoom out' }).count()) await click(page.getByRole('button', { name: 'Zoom out' }))
  await play(1300)
  await click(scene.getByRole('button', { name: 'Tower' }))
  await play(1800)
  writeFileSync(join(OUT, 'starminal.gif'), gif(frames.map(f => PNG.sync.read(f))))
  await page.context().close()
}

/** One palette for all frames, and only what changed since the frame before, which keeps the file small. */
function gif(frames) {
  const { width, height } = frames[0], pixels = width * height
  const some = frames.filter((_, i) => i % Math.ceil(frames.length / 8) === 0)
  const palette = quantize(Buffer.concat(some.map(f => f.data)), 255, { format: 'rgb565' }), clear = palette.length
  const out = GIFEncoder(), shown = new Uint8ClampedArray(pixels * 4)
  frames.forEach((frame, n) => {
    const index = applyPalette(frame.data, palette, 'rgb565')
    for (let i = 0; n && i < pixels; i++) {
      const p = i * 4
      const off = Math.abs(frame.data[p] - shown[p]) + Math.abs(frame.data[p + 1] - shown[p + 1]) + Math.abs(frame.data[p + 2] - shown[p + 2])
      if (off < 26) index[i] = clear
    }
    for (let i = 0; i < pixels; i++) if (index[i] !== clear) shown.set(frame.data.subarray(i * 4, i * 4 + 4), i * 4)
    out.writeFrame(index, width, height, { palette: n ? undefined : [...palette, [0, 0, 0]], delay: FRAME, transparent: n > 0, transparentIndex: clear, dispose: 1 })
  })
  out.finish()
  return out.bytes()
}
