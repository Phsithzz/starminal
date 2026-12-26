// Puts everything a person needs into plugin/starminal/dist, so an install needs no `npm install`.
import { cpSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { rolldown } from 'rolldown'

const ROOT = resolve(import.meta.dirname, '..'), PLUGIN = join(ROOT, 'plugin/starminal'), DIST = join(PLUGIN, 'dist')
const { version } = JSON.parse(readFileSync(join(PLUGIN, '.claude-plugin/plugin.json'), 'utf8'))
const withPage = !process.argv.includes('--no-page')

const PROGRAMS = { send: 'plugin/src/send.ts', open: 'plugin/src/openMain.ts', server: 'server/src/main.ts' }
for (const [name, input] of Object.entries(PROGRAMS)) {
  const bundle = await rolldown({ input: join(ROOT, input), platform: 'node', transform: { define: { STARMINAL_VERSION: JSON.stringify(version) } } })
  await bundle.write({ file: join(DIST, `${name}.mjs`), format: 'esm', codeSplitting: false })
  await bundle.close()
}
if (withPage) {
  rmSync(join(DIST, 'web'), { recursive: true, force: true })
  cpSync(join(ROOT, 'web/dist'), join(DIST, 'web'), { recursive: true })
}
console.log(`plugin ${version} is in ${DIST}${withPage ? '' : ' (without the page)'}`)
