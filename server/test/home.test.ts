import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from 'vitest'
import { openHome } from '../src/home'

const empty = () => join(mkdtempSync(join(tmpdir(), 'starminal-')), 'home')

test('the key is made once and then stays', () => {
  const dir = empty(), first = openHome(dir)
  expect(first.token).toMatch(/^[\w-]{43}$/)
  expect(openHome(dir).token).toBe(first.token)
  expect(openHome(empty()).token).not.toBe(first.token)
})

test('a program that comes second takes the key of the first', () => {
  const dir = empty()
  openHome(dir)
  writeFileSync(join(dir, 'token'), 'k'.repeat(43))
  expect(openHome(dir).token).toBe('k'.repeat(43))
})

test('programs that start together agree on one key', async () => {
  const base = empty(), home = new URL('../src/home.ts', import.meta.url).href, rounds = 40
  // One round rarely meets the bad moment, so every program does many at the same time as the others.
  const code = `import(${JSON.stringify(home)}).then(m => {
    const keys = []
    for (let i = 0; i < ${rounds}; i++) { while (Date.now() < ${Date.now() + 1200} + i * 25); keys.push(m.openHome(${JSON.stringify(base)} + i).token) }
    process.stdout.write(JSON.stringify(keys))
  })`
  const runs = await Promise.all(Array.from({ length: 6 }, () => promisify(execFile)(process.execPath, ['--no-warnings', '--input-type=module', '-e', code])))
  const keys = runs.map(r => JSON.parse(r.stdout) as string[])
  expect(keys[0]).toHaveLength(rounds)
  expect(keys[0]!.filter((k, i) => keys.some(other => other[i] !== k))).toEqual([])
}, 20_000)

test('a damaged key is replaced', () => {
  const dir = empty()
  openHome(dir)
  writeFileSync(join(dir, 'token'), '')
  const { token } = openHome(dir)
  expect(token).toMatch(/^[\w-]{43}$/)
  expect(readFileSync(join(dir, 'token'), 'utf8')).toBe(token)
})

test.skipIf(process.platform === 'win32')('only the owner can read the key', () => {
  const dir = empty()
  openHome(dir)
  expect(statSync(join(dir, 'token')).mode & 0o77).toBe(0)
  expect(statSync(dir).mode & 0o77).toBe(0)
})
