import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { VERSION } from './world'

const ROOT = resolve(import.meta.dirname, '../..')
const out = mkdtempSync(join(tmpdir(), 'starminal-pack-'))
const pack = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'scripts/pack-release.mjs'), '--out', out, '--no-page', ...args], { encoding: 'utf8' })
const json = (...path: string[]) => JSON.parse(readFileSync(join(...path), 'utf8'))

describe('what people get from GitHub', () => {
  beforeAll(() => { expect(pack('--tag', `v${VERSION}`)).toMatchObject({ status: 0, stderr: '' }) })
  afterAll(() => rmSync(out, { recursive: true, force: true }))

  const list = json(ROOT, '.claude-plugin/marketplace.json')
  test.each(list.plugins as { name: string; source: { path: string; ref: string } }[])('$name is where the list says, with every file it runs', ({ name, source }) => {
    const folder = join(out, source.path)
    expect(source.ref).toBe('release')
    expect(json(folder, '.claude-plugin/plugin.json')).toMatchObject({ name, version: VERSION })
    const hooks = json(folder, 'hooks/hooks.json')
    const files: string[] = [...JSON.stringify(hooks).matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+)/g)].map(m => m[1]!)
    files.push(...((hooks.modules ?? []) as string[]).map(m => join('hooks', m)))
    expect(files.length).toBeGreaterThan(0)
    for (const file of ['LICENSE', 'README.md', ...files]) expect(existsSync(join(folder, file)), file).toBe(true)
  })

  test('nothing else comes with it', () => {
    expect(readdirSync(out).sort()).toEqual(['README.md', 'starminal', 'starminal-usage'])
    expect(readdirSync(join(out, 'starminal')).sort()).toEqual(['.claude-plugin', 'LICENSE', 'README.md', 'commands', 'dist', 'hooks'])
  })

  test('the list for development has the same plugins, straight from the folder', () => {
    const dev = json(ROOT, 'plugin/.claude-plugin/marketplace.json')
    expect(dev.name).toBe(list.name)
    expect(dev.plugins.map((p: { name: string; source: string }) => [p.name, p.source])).toEqual(list.plugins.map((p: { name: string }) => [p.name, `./${p.name}`]))
  })

  test('a tag that is not the version of the plugins is refused', () => {
    const { status, stderr } = pack('--tag', 'v99.0.0')
    expect(status).toBe(1)
    expect(stderr).toContain(VERSION)
  })
})
