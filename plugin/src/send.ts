import { closeSync, openSync, readSync } from 'node:fs'
import { fromClaude, parentOf } from '@starminal/shared'
import type { Change } from '@starminal/shared'
import { openHome, type Home } from '@starminal/server/home'
import { look } from '@starminal/server/single'
import { ensureServer, portOf, startServer } from './launch'

/**
 * Claude Code runs this for every event, with the event as JSON on the standard input.
 * It never prints and never fails, because Claude Code would show that to the user.
 */

const ANSWER_WITHIN = 3000
const HEAD = 64 * 1024

type Raw = Record<string, unknown>

async function run() {
  const raw = JSON.parse(await readInput()) as Raw
  const event = raw?.hook_event_name
  if (event === 'SessionStart' || event === 'UserPromptSubmit') raw._parent = parentOf(headOf(String(raw.transcript_path ?? '')))
  raw._client = {
    entrypoint: process.env.CLAUDE_CODE_ENTRYPOINT, root: process.env.CLAUDE_PROJECT_DIR,
    address: process.env.CLAUDE_CODE_MESSAGING_SOCKET, idInApp: process.env.CLAUDE_CODE_HOST_SESSION_ID,
  }

  // Programs that start at the same time do not finish in order, so the start counts as the time of the event.
  const changes = fromClaude(raw, Math.round(performance.timeOrigin))
  if (!changes.length) return
  const home = openHome()
  if (event === 'SessionStart') await ensureServer(home)
  if (await post(home, changes) === 'gone' && event !== 'SessionEnd' && await startServer(home) !== null) await post(home, changes)
}

/** `gone` means that surely nobody got the changes, so they can be sent again. */
async function post(home: Home, changes: Change[]): Promise<'sent' | 'gone' | 'unknown'> {
  const port = portOf(home)
  // The server may be gone, and another program may have its port by now. That one gets no prompt and no key.
  if (typeof await look(port, home) !== 'object') return 'gone'
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/changes`, {
      method: 'POST', headers: { Authorization: `Bearer ${home.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(changes), signal: AbortSignal.timeout(ANSWER_WITHIN),
    })
    return res.status === 204 ? 'sent' : 'gone'
  } catch (error) {
    return (error as { cause?: { code?: string } }).cause?.code === 'ECONNREFUSED' ? 'gone' : 'unknown'
  }
}

async function readInput(): Promise<string> {
  const parts: Buffer[] = []
  for await (const part of process.stdin) parts.push(part)
  return Buffer.concat(parts).toString('utf8')
}

function headOf(file: string): string {
  try {
    const open = openSync(file, 'r')
    try {
      const head = Buffer.alloc(HEAD)
      return head.toString('utf8', 0, readSync(open, head, 0, HEAD, 0))
    } finally {
      closeSync(open)
    }
  } catch {
    // The conversation of a new session is not saved yet.
    return ''
  }
}

await run().catch(() => {})
process.exit(0)
