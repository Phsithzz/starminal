import { spawn } from 'node:child_process'
import { rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PORT, type Home } from '@starminal/server/home'
import { isOlder, look, readNote } from '@starminal/server/single'

const START_WITHIN = 8000
/** After a failed start the hooks leave it for a while. They run for every step of every session. */
const REST = 60_000

/** Filled in by scripts/build-plugin.mjs. */
declare const STARMINAL_VERSION: string

export const portOf = (home: Home) => readNote(home) ?? PORT

/** Starts the server when none runs, or when the one that runs is from an older plugin. Gives its port. */
export async function ensureServer(home: Home): Promise<number | null> {
  return await runningPort(home) ?? startServer(home)
}

/** For a person who waits for the page: tries again even right after a failed start. */
export async function ensureServerNow(home: Home): Promise<number | null> {
  rmSync(failedFile(home), { force: true })
  return ensureServer(home)
}

const failedFile = (home: Home) => join(home.dir, 'failed')
const failedAt = (home: Home) => statSync(failedFile(home), { throwIfNoEntry: false })?.mtimeMs ?? 0

async function runningPort(home: Home): Promise<number | null> {
  const port = portOf(home), found = await look(port, home)
  return typeof found === 'object' && !isOlder(found.version, STARMINAL_VERSION) ? port : null
}

/** The server decides itself whether it is needed, so it does no harm when several hooks do this at once. */
export async function startServer(home: Home): Promise<number | null> {
  if (Date.now() - failedAt(home) < REST) return null
  let crashed = false
  const child = spawn(process.execPath, [join(import.meta.dirname, 'server.mjs')], { cwd: home.dir, detached: true, stdio: 'ignore', windowsHide: true })
  // It ends with 0 when another server already does the work, and that one may still be starting.
  child.on('error', () => { crashed = true }).on('exit', code => { crashed = code !== 0 }).unref()
  const end = Date.now() + START_WITHIN
  while (Date.now() < end && !crashed) {
    await new Promise(done => setTimeout(done, 100))
    const port = await runningPort(home)
    if (port !== null) {
      rmSync(failedFile(home), { force: true })
      return port
    }
  }
  writeFileSync(failedFile(home), '')
  return null
}
