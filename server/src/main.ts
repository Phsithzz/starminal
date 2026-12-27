import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { askClaude } from './claudeList'
import { openHome } from './home'
import { serve } from './serve'
import { bringToFront } from './window'

/** Filled in by scripts/build-plugin.mjs. */
declare const STARMINAL_VERSION: string

const home = openHome()

// Nobody sees the output of this program, so the last error is kept in a file.
process.on('uncaughtException', error => {
  try { writeFileSync(join(home.dir, 'crash.log'), `${new Date().toISOString()} ${STARMINAL_VERSION} ${error.stack}\n`, { mode: 0o600 }) } catch { /* nothing left to try */ }
  process.exit(1)
})

const running = await serve({ home, version: STARMINAL_VERSION, webDir: join(import.meta.dirname, 'web'), list: askClaude, ...(process.platform === 'win32' && { front: bringToFront }) })
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => void running?.stop().then(() => process.exit(0)))
