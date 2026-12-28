import { createHash, timingSafeEqual } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http'
import { extname, join } from 'node:path'
import { proofOf, readChange, type App, type Found } from '@starminal/shared'
import { isOtherUser as isOther } from './caller'
import type { Hub } from './hub'
import { createPasses } from './passes'

const MAX_BODY = 1024 * 1024
const MAX_UNSENT = 16 * 1024 * 1024
const PING_EVERY = 15_000

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
}
/** The page may load its own files and talk to this server, and nothing else. */
export const POLICY = [
  "default-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ')

type Options = {
  hub: Hub; token: string; version: string; webDir?: string; onQuit(): void
  /** Brings the window of a session to the front. Missing where nobody has built that yet. */
  goTo?(session: string): Promise<Found>
  /** Whether another user of this computer opened the connection between these ports. */
  isOtherUser?(from: number, to: number): boolean
}

export function createApp({ hub, token, version, webDir, onQuit, goTo, isOtherUser = isOther }: Options): RequestListener {
  // VS Code opens a link by itself, on every system.
  const reach: App[] = goTo ? ['vscode', 'terminal', 'desktop', 'unknown'] : ['vscode']
  const passes = createPasses()
  const files = webDir ? listFiles(webDir) : new Map<string, string>()

  return (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    const path = (req.url ?? '/').split('?')[0]!
    if (!isOwnAddress(req)) return end(res, 403)
    if (path === '/api/health') return void tellWho(req, res, version, token)
    const route = `${req.method} ${path}`
    // The page has no key yet when it comes with a pass.
    if (route === 'POST /api/key') return isOtherUser(req.socket.remotePort!, req.socket.localPort!) ? end(res, 403) : void takePass(req, res, passes, token)
    if (path === '/api/key') return end(res, 405)
    if (path.startsWith('/api/') && !hasKey(req, token)) return end(res, 401)
    if (route === 'POST /api/pass') return json(res, { pass: passes.make() })
    if (route === 'POST /api/changes') return void takeChanges(req, res, hub)
    if (route === 'GET /api/stream') return stream(res, hub, reach)
    if (route === 'POST /api/goto' && goTo) return void takeWish(req, res, hub, goTo)
    if (route === 'POST /api/quit') return void res.on('finish', onQuit).writeHead(204).end()
    if (['/api/changes', '/api/stream', '/api/quit', '/api/goto', '/api/pass'].includes(path)) return end(res, 405)
    if (path.startsWith('/api/')) return end(res, 404)
    if (req.method !== 'GET' && req.method !== 'HEAD') return end(res, 405)
    sendFile(res, files.get(path === '/' ? '/index.html' : path), path)
  }
}

/* ---------- who is asking ---------- */

/** A website can point its own name at this computer. The browser still sends that name, so it shows here. */
function isOwnAddress(req: IncomingMessage): boolean {
  const port = req.socket.localPort
  const own = [`127.0.0.1:${port}`, `localhost:${port}`]
  const { host, origin } = req.headers
  return own.includes(host ?? '') && (origin === undefined || own.includes(origin.replace(/^http:\/\//, '')))
}

/** Says what this is. Who asks a question also gets a proof that this server has the key, see `proofOf`. */
async function tellWho(req: IncomingMessage, res: ServerResponse, version: string, token: string) {
  const question = new URLSearchParams(req.url!.split('?')[1]).get('ask') ?? ''
  json(res, { app: 'starminal', version, ...(/^[\w-]{20,100}$/.test(question) && { proof: await proofOf(token, req.socket.localPort!, question) }) })
}

const digest = (text: string) => createHash('sha256').update(text).digest()
const hasKey = (req: IncomingMessage, token: string) => timingSafeEqual(digest(req.headers.authorization ?? ''), digest(`Bearer ${token}`))

/* ---------- answers ---------- */

const end = (res: ServerResponse, status: number) => { res.writeHead(status).end() }
const json = (res: ServerResponse, value: unknown) => { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(value)) }

/** Gives the text of a request, or null when it is too long. */
async function readBody(req: IncomingMessage): Promise<string | null> {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size <= MAX_BODY) parts.push(part)
  }
  return size > MAX_BODY ? null : Buffer.concat(parts).toString('utf8')
}

async function takeChanges(req: IncomingMessage, res: ServerResponse, hub: Hub) {
  try {
    const body = await readBody(req)
    if (body === null) return end(res, 413)
    const list: unknown = JSON.parse(body)
    if (!Array.isArray(list)) return end(res, 400)
    const now = Date.now()
    hub.push(list.flatMap(value => readChange(value, now) ?? []))
    end(res, 204)
  } catch {
    if (!res.headersSent) end(res, 400)
  }
}

async function takePass(req: IncomingMessage, res: ServerResponse, passes: ReturnType<typeof createPasses>, token: string) {
  try {
    const { pass } = JSON.parse(await readBody(req) ?? '') as { pass?: unknown }
    if (passes.use(pass)) json(res, { key: token })
    else end(res, 403)
  } catch {
    if (!res.headersSent) end(res, 400)
  }
}

/** The page only names a session. Which program that is, the server finds out by itself. */
async function takeWish(req: IncomingMessage, res: ServerResponse, hub: Hub, goTo: NonNullable<Options['goTo']>) {
  try {
    const wish = JSON.parse(await readBody(req) ?? '') as { session?: unknown } | null
    const session = hub.state().sessions.find(s => s.id === wish?.session && s.status !== 'closed')
    if (!session) return end(res, 404)
    json(res, { found: await goTo(session.id) })
  } catch {
    if (!res.headersSent) end(res, 400)
  }
}

function stream(res: ServerResponse, hub: Hub, reach: App[]) {
  const send = (event: string, data: unknown) => {
    // A page that stopped reading would fill the memory. It connects again and gets everything.
    if (res.writableLength > MAX_UNSENT) return void res.destroy()
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
  send('state', hub.state())
  send('reach', reach)
  const stop = hub.watch(change => send('change', change))
  const ping = setInterval(() => res.write(': ping\n\n'), PING_EVERY)
  res.on('close', () => { stop(); clearInterval(ping) })
}

/* ---------- the page ---------- */

/** Only files found here at the start can ever be sent, so no address can reach outside the folder. */
function listFiles(dir: string): Map<string, string> {
  // Without the page the sessions are still worth keeping, for when it is back.
  if (!existsSync(dir)) return new Map()
  const found = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  return new Map(found.map(f => {
    const full = join(f.parentPath, f.name)
    return [full.slice(dir.length).replace(/\\/g, '/').replace(/^\/?/, '/'), full]
  }))
}

function sendFile(res: ServerResponse, file: string | undefined, path: string) {
  let body: Buffer | string
  try {
    if (!file) return end(res, 404)
    body = readFileSync(file)
  } catch {
    return end(res, 404)
  }
  const isPage = file.endsWith('.html')
  if (isPage) body = body.toString('utf8').replace('<head>', '<head><meta name="starminal" content="live">')
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Content-Security-Policy': POLICY,
    // Names in this folder change with their content.
    'Cache-Control': path.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache',
  }).end(body)
}
