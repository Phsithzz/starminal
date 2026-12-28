import { isSecretPath, maskLines, maskSecrets } from './privacy'
import { GAP, MAX_SAYS, type App, type Ask, type Change, type ChangeBody, type FileChange, type Line, type PlanItem, type Step } from './types'

const MAX_LINES = 400
const MAX_LINE = 400
const MAX_TEXT = 500

type Raw = Record<string, any>

const APPS: Record<string, App> = {
  cli: 'terminal', 'claude-vscode': 'vscode', 'claude-desktop': 'desktop', 'sdk-cli': 'headless', 'sdk-ts': 'headless', 'sdk-py': 'headless',
}

/** Turns one Claude Code event into changes. Unknown or broken events give none. */
export function fromClaude(raw: Raw, at: number): Change[] {
  if (typeof raw?.session_id !== 'string') return []
  // Claude moves between folders. The one where the session began gives a file the same name every time.
  const root = [raw._client?.root, raw.cwd].find(folder => folder && typeof folder === 'string') ?? ''
  const about = {
    session: raw.session_id,
    at,
    ...(root && { name: slashes(root).split('/').filter(Boolean).at(-1) ?? '' }),
    ...(raw._client && { app: APPS[raw._client.entrypoint] ?? 'unknown' }),
    ...(typeof raw.model === 'string' && { model: raw.model }),
    ...(typeof raw._client?.address === 'string' && { address: addressOf(raw._client.address) }),
    ...(typeof raw._client?.idInApp === 'string' && { idInApp: raw._client.idInApp }),
  }
  return bodies(raw, root, at).map(body => ({ ...about, ...body }))
}

function bodies(raw: Raw, root: string, at: number): ChangeBody[] {
  const input: Raw = raw.tool_input ?? {}
  const tool: string = raw.tool_name ?? ''
  const agent = raw.agent_id ? { agent: raw.agent_id as string } : {}

  switch (raw.hook_event_name) {
    case 'SessionStart':
      return [{ type: 'start', ...(raw._parent && { parentId: String(raw._parent) }) }]
    case 'UserPromptSubmit':
      return [...(raw._parent ? [{ type: 'start', parentId: String(raw._parent) } as const] : []), { type: 'prompt', text: userWords(String(raw.prompt ?? '')) }, ...messages(String(raw.prompt ?? ''))]
    case 'PreToolUse':
      if (tool === 'AskUserQuestion') return []
      return planOf(tool, input) ?? [{ type: 'step', step: stepOf(tool, input, root), ...agent }]
    case 'PostToolUse':
      if (planOf(tool, input)) return []
      return [{ type: 'stepEnd', tool, ...agent, ...result(tool, input, raw.tool_response ?? {}, root, at) }, ...shellEdits(raw.tool_response?.bashEditDiff, root, at)]
    case 'PostToolUseFailure': {
      const step = stepOf(tool, input, root)
      return [{ type: 'stepEnd', tool, ok: false, ...agent, step: raw.is_interrupt && step.kind === 'test' ? { ...step, kind: 'run' } : step }]
    }
    case 'PermissionRequest':
      return [{ type: 'ask', ask: askOf(tool, input, root) }, ...(FOR_USER.has(tool) ? [{ type: 'waiting' } as const] : [])]
    case 'Notification':
      return raw.notification_type === 'permission_prompt' ? [{ type: 'waiting' }] : []
    case 'SubagentStart':
      return [{ type: 'agentStart', agent: { id: String(raw.agent_id), type: String(raw.agent_type ?? '') } }]
    case 'SubagentStop':
      return [{ type: 'agentEnd', id: String(raw.agent_id) }]
    case 'TaskCreated':
      return [{ type: 'planItem', id: String(raw.task_id), text: clip(String(raw.task_subject ?? ''), 200), state: 'todo' }]
    case 'TaskCompleted':
      return [{ type: 'planItem', id: String(raw.task_id), state: 'done' }]
    case 'Stop':
      return [...says(raw.last_assistant_message), { type: 'turnEnd' }]
    case 'StopFailure':
      return [...says(raw.error_details ?? raw.error), { type: 'turnEnd' }]
    case 'Interrupt':
      return [{ type: 'idle' }]
    case 'SessionEnd':
      return [{ type: 'end' }]
    case 'session.state': {
      const status = raw.e?.status
      return status === 'busy' ? [{ type: 'working' }] : status === 'waiting' || status === 'idle' ? [{ type: status }] : []
    }
    case 'session.measure':
      return raw.e ? [usageOf(raw.e)] : []
    default:
      return []
  }
}

/* ---------- words ---------- */

const SYSTEM_BLOCK = /<(cross-session-message|browser_instruction|system-reminder|task-notification|ide_\w+|local-command-\w+|command-(?:name|message))\b[^>]*>[\s\S]*?<\/\1>/g

/** The prompt without the text that apps add around it. Empty when the user typed nothing. */
export function userWords(prompt: string): string {
  // Opening the page is not a task, so the card keeps the title it had.
  if (/^(\[SYSTEM NOTIFICATION|\/starminal:)/.test(prompt)) return ''
  return clip(prompt.replace(SYSTEM_BLOCK, ' ').replace(/<\/?pasted_content\b[^>]*>/g, ' '))
}

/** The file name of a socket or a pipe. The folder before it says nothing more, and may hold the name of the user. */
const addressOf = (path: string) => path.split(/[\\/:]/).at(-1)!

/** Messages from other sessions arrive as a prompt of their own. Anywhere else such a text is only a quote. */
function messages(prompt: string): ChangeBody[] {
  if (!prompt.startsWith('<cross-session-message ')) return []
  return [...prompt.matchAll(/^<cross-session-message\b[^>\n]*? from="([^"\n]+)"/gm)].map(([, from]) => ({ type: 'message', from: addressOf(from!) }))
}

/** Every text that people or the AI wrote goes through here or through `says`, so no key gets past. */
const clip = (text: string, max = MAX_TEXT) => {
  const flat = maskSecrets(text.replace(/\s+/g, ' ').trim())
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat
}
/** The last words keep their lines, because the page can show them whole. */
function says(raw: unknown): ChangeBody[] {
  const text = typeof raw === 'string' ? maskSecrets(raw.replace(/\r\n/g, '\n').trim()) : ''
  return text ? [{ type: 'says', text: text.length > MAX_SAYS ? text.slice(0, MAX_SAYS - 1) + '…' : text }] : []
}

/* ---------- steps ---------- */

const READS = new Set(['Read', 'Glob', 'Grep', 'LS', 'NotebookRead', 'WebFetch', 'WebSearch'])
const EDITS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const SHELLS = new Set(['Bash', 'PowerShell'])
const AGENTS = new Set(['Agent', 'Task'])

function stepOf(tool: string, input: Raw, root: string): Step {
  const path = input.file_path ?? input.notebook_path
  if (EDITS.has(tool)) return { kind: 'edit', target: shortPath(String(path ?? ''), root) }
  if (READS.has(tool)) return { kind: 'read', target: path ? shortPath(String(path), root) : clip(String(input.pattern ?? input.url ?? input.query ?? ''), 120) }
  if (SHELLS.has(tool)) return { kind: isTest(String(input.command ?? '')) ? 'test' : 'run', target: commandLine(input.command) }
  if (AGENTS.has(tool)) return { kind: 'agent', target: clip(String(input.description ?? input.subagent_type ?? ''), 120) }
  return { kind: 'other', target: tool.replace(/^mcp__(.+?)__/, '$1: ') }
}

function commandLine(command: unknown): string {
  const text = String(command ?? '').replace(/^\s*cd\s+("[^"]*"|'[^']*'|\S+)\s*(&&|;)\s*/, '')
  return clip(text, 120)
}

const TEST_COMMAND = [
  /^(npm|pnpm|yarn|bun)\s+(run\s+)?(t|test)\b/, /^(vitest|jest|pytest|mocha|ava|phpunit|rspec|playwright\s+test|cypress\s+run)\b/,
  /^(flutter|dart|go|cargo|dotnet|deno|mvn|gradle|\.\/gradlew)\s+test\b/, /^node\s+(--test\b|\S+\.(test|spec)\.\w+)/, /^python3?\s+-m\s+(pytest|unittest)\b/,
]

/** Looks only at how each part of the command starts, so `npm install vitest` is not a test. */
function isTest(command: string): boolean {
  return command.replace(/"[^"]*"|'[^']*'/g, '""').split(/&&|\|\||[;|\n]/).some(part => {
    const start = part.trim().replace(/^(\w+=\S*\s+)+/, '').replace(/^(npx|bunx|pnpm exec|yarn dlx)\s+(-\S+\s+)*/, '')
    return TEST_COMMAND.some(t => t.test(start))
  })
}

/** A pipe hides the exit code of the tests, so their own summary decides. */
const testsFailed = (output: unknown) => /\b[1-9]\d*\s+(failed|failing|failures?)\b|^\s*FAIL(ED)?\b/m.test(String(output ?? ''))

function result(tool: string, input: Raw, response: Raw, root: string, at: number): { step: Step; ok: boolean; file?: FileChange } {
  const step = stepOf(tool, input, root)
  if (step.kind === 'test') {
    if (input.run_in_background || response.backgroundTaskId) return { step: { ...step, kind: 'run' }, ok: true }
    return { step, ok: !testsFailed(response.stdout) }
  }
  return step.kind === 'edit' ? { step, ok: true, file: fileOf(input, response, root, at) } : { step, ok: true }
}

/* ---------- files ---------- */

const slashes = (path: string) => path.replace(/\\/g, '/')

/** The path inside the project folder, or the whole path when the file is somewhere else. */
function shortPath(path: string, root: string): string {
  const full = slashes(path), start = slashes(root).replace(/\/$/, '') + '/'
  return full.toLowerCase().startsWith(start.toLowerCase()) ? full.slice(start.length) : full
}

function fileOf(input: Raw, response: Raw, root: string, at: number): FileChange {
  return changeOf(String(input.file_path ?? input.notebook_path ?? response.filePath ?? ''), linesOf(input, response), root, at)
}

/** Claude often edits with a script. Claude Code then tells which files the command changed, in auto mode at least. */
function shellEdits(diff: Raw | undefined, root: string, at: number): ChangeBody[] {
  const files: Raw[] = Array.isArray(diff?.files) ? diff.files : []
  return files.filter(f => typeof f?.filePath === 'string' && Array.isArray(f.hunks))
    .map(f => ({ lines: linesOfHunks(f.hunks), path: f.filePath as string })).filter(f => f.lines.length)
    .map(f => ({ type: 'file', file: changeOf(f.path, f.lines, root, at) }))
}

function changeOf(full: string, lines: Line[], root: string, at: number): FileChange {
  const count = (sign: Line['sign']) => lines.filter(l => l.sign === sign).length
  const hidden = isSecretPath(full), first = hidden ? [] : lines.slice(0, MAX_LINES)
  // First hidden, then cut, because half a key would not be found.
  const texts = maskLines(first.map(l => l.text), full)
  return {
    path: shortPath(full, root), at, added: count('+'), removed: count('-'),
    patch: first.map(({ sign }, i) => ({ sign, text: texts[i]!.slice(0, MAX_LINE) })),
    ...(hidden && { hidden }),
    ...(!hidden && lines.length > MAX_LINES && { cut: true }),
  }
}

function linesOf(input: Raw, response: Raw): Line[] {
  const hunks: Raw[] = Array.isArray(response.structuredPatch) ? response.structuredPatch : []
  if (!hunks.length) {
    const text = String(response.content ?? input.content ?? input.new_source ?? '').replace(/\r?\n$/, '')
    return text ? text.split(/\r?\n/).map(text => ({ sign: '+', text })) : []
  }
  return linesOfHunks(hunks)
}

function linesOfHunks(hunks: Raw[]): Line[] {
  return hunks.filter(h => Array.isArray(h?.lines)).flatMap((hunk, i) => [
    ...(i ? [{ sign: ' ', text: GAP } satisfies Line] : []),
    ...(hunk.lines as string[]).filter(l => !l.startsWith('\\')).map(l => ({ sign: (l[0] ?? ' ') as Line['sign'], text: l.slice(1) })),
  ])
}

/* ---------- questions, plans, usage ---------- */

function askOf(tool: string, input: Raw, root: string): Ask {
  if (tool === 'AskUserQuestion') return { kind: 'question', text: clip(String(input.questions?.[0]?.question ?? '')), tool }
  if (tool === 'ExitPlanMode') return { kind: 'other', text: '', tool }
  return { kind: 'permission', text: stepOf(tool, input, root).target, tool }
}

/** Only the user can answer these. Any other request may be settled by a rule or by auto mode. */
const FOR_USER = new Set(['AskUserQuestion', 'ExitPlanMode'])

const PLAN_STATE: Record<string, PlanItem['state']> = { in_progress: 'doing', completed: 'done' }

/** The step list, from the terminal's to-do tool or from the plan tool of the desktop app. */
function planOf(tool: string, input: Raw): ChangeBody[] | undefined {
  const isDesktop = tool === 'mcp__ccd_turn__update_plan'
  if (!isDesktop && tool !== 'TodoWrite') return undefined
  const items = isDesktop ? input.items : input.todos
  if (!Array.isArray(items)) return input.advance ? [{ type: 'planAdvance' }] : []
  return [{ type: 'plan', items: items.map(i => ({ text: clip(String(i.content ?? ''), 200), state: PLAN_STATE[i.status] ?? 'todo' })) }]
}

function usageOf(e: Raw): ChangeBody {
  return {
    type: 'usage',
    ...(typeof e.context?.percent === 'number' && { context: { percent: e.context.percent, tokens: e.context.tokens ?? 0 } }),
    ...(typeof e.cost?.usd === 'number' && { costUsd: e.cost.usd }),
    ...(Array.isArray(e.rateLimits) && {
      limits: e.rateLimits.map((l: Raw) => ({ kind: String(l.kind), percentUsed: Number(l.percentUsed), ...(l.resetsAt && { resetsAt: String(l.resetsAt) }) })),
    }),
  }
}

/* ---------- forks ---------- */

/** The session that this one was forked from. It is in the first lines of the saved conversation, once the first prompt is sent. */
export function parentOf(transcriptHead: string): string | undefined {
  const line = transcriptHead.split('\n').find(l => l.includes('"type":"derived-from"'))
  try {
    const { sessions } = JSON.parse(line ?? '{}')
    const id = Array.isArray(sessions) && sessions.filter(s => s?.via === 'fork').at(-1)?.id
    return typeof id === 'string' ? id : undefined
  } catch {
    return undefined
  }
}
