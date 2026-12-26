import { spawn } from 'node:child_process'

type Parts = { key: string; start(): Promise<number | null>; browse(url: string): Promise<boolean> }

/** Opens the page and gives the words for the user. The key stays out of them, because they are kept in the conversation. */
export async function openPage({ key, start, browse }: Parts): Promise<string> {
  const port = await start()
  if (port === null) return 'Starminal could not start its local server.'
  return await browse(`http://127.0.0.1:${port}/#key=${key}`)
    ? 'Starminal is open in your browser.'
    : 'Starminal is running, but it could not open a browser on this computer.'
}

export function browserCommand(system: NodeJS.Platform, url: string): [string, string[]] {
  if (system === 'win32') return ['rundll32', ['url.dll,FileProtocolHandler', url]]
  return [system === 'darwin' ? 'open' : 'xdg-open', [url]]
}

export function browse(url: string): Promise<boolean> {
  const [command, args] = browserCommand(process.platform, url)
  return new Promise(done => {
    const child = spawn(command, args, { stdio: 'ignore', detached: true })
    child.on('error', () => done(false)).on('exit', code => done(code === 0)).unref()
    // On Linux the command may stay as long as the browser is open.
    setTimeout(() => done(true), 3000)
  })
}
