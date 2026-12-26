import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { expect, test } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../..')
/** Folder → the project folders it may import from. The inner layers do not know the outer ones. */
const RULES: Record<string, string[]> = {
  'shared/src': ['shared/src'],
  'server/src': ['server/src', 'shared/src'],
  // A hook runs for every step of the AI, so it takes only what it needs from the server.
  'plugin/src': ['plugin/src', 'shared/src', 'server/src/home', 'server/src/single'],
  'web/src/lib': ['web/src/lib', 'shared/src'],
  'web/src/source': ['web/src/source', 'web/src/lib', 'shared/src'],
  'web/src/ui/kit': ['web/src/ui/kit'],
  'web/src/ui': ['web/src/ui', 'web/src/lib', 'shared/src'],
  'web/src/theme': ['web/src/theme', 'web/src/lib', 'shared/src'],
  'web/src/app': ['web/src', 'shared/src'],
}
const layerOf = (file: string) => Object.keys(RULES).filter(l => file.startsWith(l + '/')).sort((a, b) => b.length - a.length)[0]
const inside = (file: string, folders: string[]) => folders.some(f => file === f || file.startsWith(f + '/'))

const files = ['shared/src', 'server/src', 'plugin/src', 'web/src'].flatMap(dir =>
  readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f)).map(f => `${dir}/${f.replace(/\\/g, '/')}`))
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const importsOf = (file: string) => [...read(file).matchAll(/^(?:import\s*'|(?:import|export|\}).*\sfrom\s*')([^']+)'|\bimport\('([^']+)'\)/gm)].map(m => (m[1] ?? m[2])!)

test('every source file belongs to a layer', () => {
  expect(files.length).toBeGreaterThan(5)
  expect(files.filter(f => !layerOf(f))).toEqual([])
})

test('layers import only from the layers below them', () => {
  const broken = files.flatMap(file => importsOf(file).flatMap(path => {
    const target = path === '@starminal/shared' ? 'shared/src/index' : path.startsWith('@starminal/server/') ? path.replace('@starminal/server', 'server/src') : path.startsWith('.') ? relative(ROOT, resolve(ROOT, file, '..', path)).replace(/\\/g, '/') : null
    return target && !inside(target, RULES[layerOf(file)!]!) ? [`${file} → ${target}`] : []
  }))
  expect(broken).toEqual([])
})

test('the shared layer uses no library, DOM or Node module', () => {
  expect(files.filter(f => f.startsWith('shared/')).flatMap(f => importsOf(f).filter(p => !p.startsWith('.')).map(p => `${f} → ${p}`))).toEqual([])
})

test('the server and the plugin use only what comes with Node', () => {
  const others = files.filter(f => /^(server|plugin)\//.test(f)).flatMap(f => importsOf(f).filter(p => !/^(\.|node:|@starminal\/)/.test(p)).map(p => `${f} → ${p}`))
  expect(others).toEqual([])
})

test('components take their colors from the design system', () => {
  const raw = files.filter(f => f.startsWith('web/src/ui/') || f.startsWith('web/src/app/')).filter(f => /#[0-9a-f]{3,8}\b|rgba?\(/i.test(read(f)))
  expect(raw).toEqual([])
})
