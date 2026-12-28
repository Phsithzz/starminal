import { spawn } from 'node:child_process'

type Parts = { start(): Promise<number | null>; getPass(port: number): Promise<string | null>; browse(url: string): Promise<boolean> }

/** Opens the page and gives the words for the user. The pass stays out of them, because they are kept in the conversation. */
export async function openPage({ start, getPass, browse }: Parts): Promise<string> {
  const port = await start(), pass = port === null ? null : await getPass(port)
  if (pass === null) return 'Starminal could not start its local server.'
  return await browse(`http://127.0.0.1:${port}/#pass=${pass}`)
    ? 'Starminal is open in your browser.'
    : 'Starminal is running, but it could not open a browser on this computer.'
}

/** Asks for a pass that opens the page once. The key itself never stands in an address, where other programs could see it. */
export const passWith = (key: string) => async (port: number): Promise<string | null> => {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/pass`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(3000) })
    return (await res.json() as { pass: string }).pass
  } catch {
    return null
  }
}

type Command = { command: string; args: string[]; input?: string }

/** The ways to open an address, the best first. */
export function browserCommands(system: NodeJS.Platform, url: string): Command[] {
  if (system === 'win32') return [{ command: 'rundll32', args: ['url.dll,FileProtocolHandler', url] }]
  if (system !== 'darwin') return [{ command: 'xdg-open', args: [url] }]
  // Every user of a Mac sees how the others started their programs, so the address goes in another way there.
  return [{ command: 'osascript', args: ['-'], input: `open location "${url}"` }, { command: 'open', args: [url] }]
}

export async function browse(url: string): Promise<boolean> {
  for (const way of browserCommands(process.platform, url)) if (await run(way)) return true
  return false
}

function run({ command, args, input }: Command): Promise<boolean> {
  return new Promise(done => {
    const child = spawn(command, args, { stdio: [input ? 'pipe' : 'ignore', 'ignore', 'ignore'], detached: true })
    child.on('error', () => done(false)).on('exit', code => done(code === 0)).unref()
    child.stdin?.on('error', () => {}).end(input)
    // On Linux the command may stay as long as the browser is open.
    setTimeout(() => done(true), 3000)
  })
}
