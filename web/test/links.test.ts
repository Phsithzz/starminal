import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { DISCORD } from '../src/lib/links'

test('the README leads to the same Discord as the page', () => {
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8')
  expect(DISCORD).toMatch(/^https:\/\/discord\.gg\/\w+$/)
  expect(readme.match(/https:\/\/discord\.gg\/\w+/g)).toEqual([DISCORD])
})
