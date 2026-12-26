import { randomBytes } from 'node:crypto'
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export type Home = { dir: string; token: string; stateFile: string; infoFile: string }

/** Where the server runs, unless another program is there. */
export const PORT = Number(process.env.STARMINAL_PORT) || 47700
const DEFAULT_DIR = () => process.env.STARMINAL_HOME || join(homedir(), '.starminal')

/** The folder with everything Starminal keeps on this computer. Makes it, and its secret key, the first time. */
export function openHome(dir = DEFAULT_DIR()): Home {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  return { dir, token: readKey(dir) ?? makeKey(dir), stateFile: join(dir, 'state.json'), infoFile: join(dir, 'server.json') }
}

function readKey(dir: string): string | undefined {
  try {
    const key = readFileSync(join(dir, 'token'), 'utf8')
    return /^[\w-]{43}$/.test(key) ? key : undefined
  } catch {
    return undefined
  }
}

function makeKey(dir: string): string {
  const file = join(dir, 'token'), draft = join(dir, `token.${process.pid}.${randomBytes(4).toString('hex')}`)
  // A key always appears whole, so one that cannot be read is damaged.
  if (existsSync(file) && !readKey(dir)) rmSync(file, { force: true })
  writeFileSync(draft, randomBytes(32).toString('base64url'), { mode: 0o600 })
  // A link appears whole and fails when the name is taken, so programs that start together agree on one key.
  try { linkSync(draft, file) } catch { /* another program was first */ }
  const key = readKey(dir) ?? readFileSync(draft, 'utf8')
  rmSync(draft, { force: true })
  return key
}
