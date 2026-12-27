import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { DEMO, PREVIEW, tags } from '../demo'

const root = (path: string) => new URL(`../../${path}`, import.meta.url)
const find = (name: string) => tags().find(t => t.attrs.property === name || t.attrs.name === name)?.attrs.content

test('a shared link to the demo shows a title, a sentence and a picture', () => {
  expect(find('og:title')).toMatch(/^Starminal/)
  expect(find('og:description')!.length).toBeLessThanOrEqual(160)
  expect(find('description')).toBe(find('og:description'))
  expect(find('twitter:card')).toBe('summary_large_image')
  // The sites that show the card only take a full address.
  expect(find('og:url')).toBe(DEMO)
  expect(find('og:image')).toBe(`${DEMO}preview.jpg`)
  expect(find('og:image:alt')).toBeTruthy()
})

test('the picture has the size that the tags promise', () => {
  expect(existsSync(PREVIEW)).toBe(true)
  const jpg = readFileSync(PREVIEW)
  let at = 2
  while (jpg[at] === 0xff && ![0xc0, 0xc2].includes(jpg[at + 1]!)) at += 2 + jpg.readUInt16BE(at + 2)
  expect([jpg.readUInt16BE(at + 7), jpg.readUInt16BE(at + 5)].map(String)).toEqual([find('og:image:width'), find('og:image:height')])
  expect(jpg.length).toBeLessThan(600_000)
})

test('only the demo is built with them, and the README leads to the same address', () => {
  const demo = JSON.parse(readFileSync(root('vercel.json'), 'utf8')), web = JSON.parse(readFileSync(root('web/package.json'), 'utf8'))
  expect(demo.buildCommand).toBe('npm run build:demo -w web')
  expect(web.scripts['build:demo']).toBe('vite build --mode demo')
  expect(web.scripts.build).toBe('vite build')
  expect(readFileSync(root('README.md'), 'utf8')).toContain(`(${DEMO.replace(/\/$/, '')})`)
})
