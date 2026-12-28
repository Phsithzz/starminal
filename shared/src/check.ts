import { MAX_SAYS, type Change, type ChangeBody, type FileChange, type Limit, type PlanItem, type Step } from './types'

const MINUTE = 60_000
const MAX_ID = 200
const MAX_TEXT = 2000
const MAX_LINES = 400
const MAX_LINE = 400
const MAX_ITEMS = 200

type Raw = Record<string, unknown>

/** Reads one change that another program sent. Gives null when it is not one, and keeps only what the page knows. */
export function readChange(value: unknown, now: number): Change | null {
  const raw = record(value)
  if (!raw || !isId(raw.session) || !isNumber(raw.at)) return null
  const body = readBody(raw)
  if (!body) return null
  return {
    session: raw.session,
    // A wrong clock would put the session in the past or the future for good.
    at: Math.abs(raw.at - now) > MINUTE ? now : raw.at,
    ...(typeof raw.name === 'string' && { name: cut(raw.name, MAX_ID) }),
    ...(isOneOf(raw.app, ['terminal', 'vscode', 'desktop', 'headless', 'unknown']) && { app: raw.app }),
    ...(typeof raw.model === 'string' && { model: cut(raw.model, MAX_ID) }),
    ...(isId(raw.address) && { address: raw.address }),
    ...(isId(raw.idInApp) && { idInApp: raw.idInApp }),
    ...body,
  }
}

function readBody(raw: Raw): ChangeBody | null {
  switch (raw.type) {
    case 'waiting': case 'working': case 'idle': case 'turnEnd': case 'planAdvance': case 'end':
      return { type: raw.type }
    case 'start':
      return { type: 'start', ...(isId(raw.parentId) && { parentId: raw.parentId }) }
    case 'prompt': case 'says':
      return typeof raw.text === 'string' ? { type: raw.type, text: cut(raw.text, raw.type === 'says' ? MAX_SAYS : MAX_TEXT) } : null
    case 'message':
      return isId(raw.from) ? { type: 'message', from: raw.from } : null
    case 'step': {
      const step = readStep(raw.step)
      return step && { type: 'step', step, ...agentOf(raw) }
    }
    case 'stepEnd': {
      const step = readStep(raw.step), file = readFile(raw.file)
      return step && { type: 'stepEnd', step, ok: raw.ok === true, ...(typeof raw.tool === 'string' && { tool: cut(raw.tool, MAX_ID) }), ...(file && { file }), ...agentOf(raw) }
    }
    case 'file': {
      const file = readFile(raw.file)
      return file && { type: 'file', file }
    }
    case 'ask': {
      const ask = record(raw.ask)
      if (!ask || !isOneOf(ask.kind, ['question', 'permission', 'other']) || typeof ask.text !== 'string') return null
      return { type: 'ask', ask: { kind: ask.kind, text: cut(ask.text), ...(typeof ask.tool === 'string' && { tool: cut(ask.tool, MAX_ID) }) } }
    }
    case 'plan':
      return Array.isArray(raw.items) ? { type: 'plan', items: raw.items.slice(0, MAX_ITEMS).flatMap(readItem) } : null
    case 'planItem':
      return isId(raw.id) && isPlanState(raw.state) ? { type: 'planItem', id: raw.id, state: raw.state, ...(typeof raw.text === 'string' && { text: cut(raw.text) }) } : null
    case 'agentStart': {
      const agent = record(raw.agent)
      return agent && isId(agent.id) ? { type: 'agentStart', agent: { id: agent.id, type: cut(String(agent.type ?? ''), MAX_ID) } } : null
    }
    case 'agentEnd':
      return isId(raw.id) ? { type: 'agentEnd', id: raw.id } : null
    case 'usage': {
      const context = record(raw.context)
      return {
        type: 'usage',
        ...(context && isNumber(context.percent) && { context: { percent: context.percent, tokens: isNumber(context.tokens) ? context.tokens : 0 } }),
        ...(isNumber(raw.costUsd) && { costUsd: raw.costUsd }),
        ...(Array.isArray(raw.limits) && { limits: raw.limits.slice(0, MAX_ITEMS).flatMap(readLimit) }),
      }
    }
    case 'seen':
      return isOneOf(raw.status, ['working', 'waiting', 'done']) ? { type: 'seen', status: raw.status, ...(isNumber(raw.startedAt) && { startedAt: raw.startedAt }) } : null
    default:
      return null
  }
}

function readStep(value: unknown): Step | null {
  const step = record(value)
  return step && isOneOf(step.kind, ['read', 'edit', 'run', 'test', 'agent', 'other']) && typeof step.target === 'string' ? { kind: step.kind, target: cut(step.target) } : null
}

function readFile(value: unknown): FileChange | null {
  const file = record(value)
  if (!file || typeof file.path !== 'string' || !isNumber(file.at)) return null
  const hidden = file.hidden === true
  const lines = Array.isArray(file.patch) && !hidden ? file.patch : []
  return {
    path: cut(file.path), at: file.at, added: isNumber(file.added) ? file.added : 0, removed: isNumber(file.removed) ? file.removed : 0,
    patch: lines.slice(0, MAX_LINES).flatMap(l => {
      const line = record(l)
      return line && isOneOf(line.sign, ['+', '-', ' ']) && typeof line.text === 'string' ? [{ sign: line.sign, text: line.text.slice(0, MAX_LINE) }] : []
    }),
    ...((file.cut === true || lines.length > MAX_LINES) && { cut: true }),
    ...(hidden && { hidden }),
  }
}

function readItem(value: unknown): PlanItem[] {
  const item = record(value)
  return item && typeof item.text === 'string' && isPlanState(item.state) ? [{ ...(isId(item.id) && { id: item.id }), text: cut(item.text), state: item.state }] : []
}

function readLimit(value: unknown): Limit[] {
  const limit = record(value)
  return limit && isId(limit.kind) && isNumber(limit.percentUsed)
    ? [{ kind: limit.kind, percentUsed: limit.percentUsed, ...(typeof limit.resetsAt === 'string' && { resetsAt: cut(limit.resetsAt, MAX_ID) }) }] : []
}

const agentOf = (raw: Raw) => (isId(raw.agent) ? { agent: raw.agent } : {})
const record = (value: unknown): Raw | null => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Raw) : null)
const cut = (text: string, max = MAX_TEXT) => text.slice(0, max)
const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= MAX_ID
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isOneOf = <T extends string>(value: unknown, list: readonly T[]): value is T => list.includes(value as T)
const isPlanState = (value: unknown): value is PlanItem['state'] => isOneOf(value, ['todo', 'doing', 'done'])
