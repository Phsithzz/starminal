// Puts the built plugins into one folder, the way the branch `release` holds them for people who install from GitHub.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const ROOT = resolve(import.meta.dirname, '..')
const { values } = parseArgs({ options: { out: { type: 'string', default: 'release' }, tag: { type: 'string' }, 'no-page': { type: 'boolean' } } })
const out = resolve(values.out), stop = why => { console.error(why); process.exit(1) }
const PAGE = ['index.html', 'library-licenses.txt', 'font-licenses.txt'].map(f => `dist/web/${f}`)
const PLUGINS = {
  starminal: ['dist/send.mjs', 'dist/open.mjs', 'dist/server.mjs', ...(values['no-page'] ? [] : PAGE)],
  'starminal-usage': ['dist/usage.js'],
}

mkdirSync(out, { recursive: true })
for (const [name, built] of Object.entries(PLUGINS)) {
  const from = join(ROOT, 'plugin', name), to = join(out, name)
  const { version } = JSON.parse(readFileSync(join(from, '.claude-plugin/plugin.json'), 'utf8'))
  // Claude Code only offers an update when this number changes.
  if (values.tag && values.tag !== `v${version}`) stop(`The tag is ${values.tag}, but ${name} has version ${version} in its plugin.json.`)
  const missing = built.filter(f => !existsSync(join(from, f)))
  if (missing.length) stop(`Run \`npm run build\` first. ${name} has no ${missing.join(', ')}.`)
  rmSync(to, { recursive: true, force: true })
  cpSync(from, to, { recursive: true })
  cpSync(join(ROOT, 'LICENSE'), join(to, 'LICENSE'))
}
writeFileSync(join(out, 'README.md'), `# Starminal, ready to run

GitHub makes this branch for every release, and Claude Code installs the plugins from it. The source and the way to install are on the branch [main](https://github.com/Phsithzz/starminal).
`)
console.log(`the release is in ${out}`)
