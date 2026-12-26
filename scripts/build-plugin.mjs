// Puts everything a person needs into the dist folder of each plugin, so an install needs no `npm install`.
import { cpSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { rolldown } from 'rolldown'

const ROOT = resolve(import.meta.dirname, '..'), PLUGIN = join(ROOT, 'plugin/starminal'), DIST = join(PLUGIN, 'dist')
const { version } = JSON.parse(readFileSync(join(PLUGIN, '.claude-plugin/plugin.json'), 'utf8'))
const withPage = !process.argv.includes('--no-page')

const PROGRAMS = {
  [join(DIST, 'send.mjs')]: 'plugin/src/send.ts',
  [join(DIST, 'open.mjs')]: 'plugin/src/openMain.ts',
  [join(DIST, 'server.mjs')]: 'server/src/main.ts',
  [join(ROOT, 'plugin/starminal-usage/dist/usage.js')]: 'plugin/src/usage.ts',
}
for (const [file, input] of Object.entries(PROGRAMS)) {
  const bundle = await rolldown({ input: join(ROOT, input), platform: 'node', transform: { define: { STARMINAL_VERSION: JSON.stringify(version) } } })
  await bundle.write({ file, format: 'esm', codeSplitting: false })
  await bundle.close()
}
if (withPage) {
  rmSync(join(DIST, 'web'), { recursive: true, force: true })
  cpSync(join(ROOT, 'web/dist'), join(DIST, 'web'), { recursive: true })
}
console.log(`plugin ${version} is in ${DIST}${withPage ? '' : ' (without the page)'}`)
