import { fromClaude, isOurs, newQuestion } from '@starminal/shared'

/** The few parts of Claude Code that this module uses. */
type Engine = {
  env: { get(name: string): Promise<string | undefined> }
  fs: { read(path: string): Promise<string> }
  http: { fetch(url: string, init?: object): Promise<{ text: string }> }
  session: { id(): Promise<string>; cwd(): Promise<string> }
}
type Hook = <E, R>($: Engine, e: E, next: (e: E) => Promise<R>) => Promise<R>

/** Listens to how much a session uses and whether it waits. It hears no tool call and changes nothing. */
export const register = (on: (event: string, hook: Hook) => void) => {
  on('session.measure', async ($, e, next) => {
    const result = await next(e)
    await send($, 'session.measure', e)
    return result
  })
  on('session.state', async ($, e, next) => {
    const result = await next(e)
    await send($, 'session.state', e)
    return result
  })
}

async function send($: Engine, hook_event_name: string, e: unknown) {
  try {
    // On Windows, Git Bash gives HOME in a form that only it understands.
    const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))
    const dir = (await $.env.get('STARMINAL_HOME')) ?? `${home}/.starminal`
    const { port } = JSON.parse(await $.fs.read(`${dir}/server.json`))
    if (!Number.isInteger(port)) return
    // The server may be gone, and another program may have its port by now.
    const key = await $.fs.read(`${dir}/token`), question = newQuestion()
    const health = await $.http.fetch(`http://127.0.0.1:${port}/api/health?ask=${question}`, { timeoutMs: 1500 })
    if (!await isOurs(JSON.parse(health.text), key, port, question)) return
    const changes = fromClaude({ hook_event_name, session_id: await $.session.id(), cwd: await $.session.cwd(), e }, Date.now())
    await $.http.fetch(`http://127.0.0.1:${port}/api/changes`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(changes), timeoutMs: 1500,
    })
  } catch {
    // Starminal is not running, and that is no reason to bother anyone.
  }
}
