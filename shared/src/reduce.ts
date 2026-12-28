import type { Change, FileChange, Heard, PlanItem, Session, State, Status } from './types'

export const MAX_FILES = 20
const MINUTE = 60_000
const CLOSED_FOR = 10 * MINUTE
const SILENT_FOR = 7 * 24 * 60 * MINUTE

export const EMPTY: State = { sessions: [], limits: [] }

/** The one place that decides what a session looks like. The server, the page and the demo all use it. */
export function reduce(state: State, change: Change): State {
  const index = state.sessions.findIndex(s => s.id === change.session)
  const before = index < 0 ? newSession(change) : state.sessions[index]!
  const after = apply(before, change)
  if (change.type === 'seen') {
    if (index < 0) Object.assign(after, { seenOnly: true, startedAt: change.startedAt ?? change.at })
  } else {
    after.lastEventAt = Math.max(before.lastEventAt, change.at)
    delete after.seenOnly
  }
  // The first folder is the name. A later one only means that the AI moved.
  if (!after.name && change.name) after.name = change.name
  if (change.model) after.model = change.model
  if (change.app && change.app !== 'unknown') after.app = change.app
  if (change.address) after.address = change.address
  if (change.idInApp) after.idInApp = change.idInApp
  if (change.type === 'message') after.heard = hear(state.sessions, after, change)

  return {
    sessions: index < 0 ? [...state.sessions, after] : state.sessions.with(index, after),
    limits: change.type === 'usage' && change.limits ? mergeLimits(state.limits, change.limits) : state.limits,
  }
}

/** Drops sessions that closed a while ago or went silent. */
export function expire(state: State, now: number): State {
  const sessions = state.sessions.filter(s => now - s.lastEventAt <= (s.status === 'closed' ? CLOSED_FOR : SILENT_FOR))
  return sessions.length === state.sessions.length ? state : { ...state, sessions }
}

function newSession(c: Change): Session {
  return {
    id: c.session, tool: 'claude-code', app: c.app ?? 'unknown', name: c.name ?? '', title: '',
    status: 'done', statusAt: c.at, startedAt: c.at, lastEventAt: c.at,
    files: [], touched: [], added: 0, removed: 0, agents: [],
  }
}

/** Always gives a new object. */
function apply(s: Session, c: Change): Session {
  switch (c.type) {
    case 'start': {
      const open = s.status === 'closed' ? to(s, 'done', c.at) : s
      return { ...open, ...(c.parentId && { parentId: c.parentId }) }
    }
    case 'prompt':
      return {
        ...to(s, 'working', c.at),
        title: c.text || s.title,
        now: undefined, says: undefined,
        plan: s.plan?.every(p => p.state === 'done') ? undefined : s.plan,
      }
    case 'step':
      if (isLate(s, c.at)) return { ...s }
      // Another tool can start while one waits for an answer, so a step never ends the waiting.
      return { ...(s.status === 'waiting' ? s : to(s, 'working', c.at)), now: c.agent ? s.now : c.step }
    case 'stepEnd': {
      const answered = s.status === 'waiting' && c.tool !== undefined && c.tool === s.ask?.tool
      const next = answered ? to(s, 'working', c.at) : s
      return c.ok && c.file ? addFile(next, c.file) : { ...next }
    }
    case 'file':
      return addFile(s, c.file)
    case 'ask':
      return { ...s, ask: c.ask }
    case 'waiting':
    case 'working':
      return to(s, c.type, c.at)
    case 'idle':
      return s.status === 'closed' ? { ...s } : { ...to(s, 'done', c.at), agents: [] }
    case 'says':
      return { ...s, says: c.text }
    case 'message':
      return { ...s }
    case 'turnEnd':
      return s.agents.length ? { ...s } : to(s, 'done', c.at)
    case 'plan':
      return { ...s, plan: c.items }
    case 'planItem':
      return { ...s, plan: setItem(s.plan ?? [], c) }
    case 'planAdvance':
      return { ...s, plan: s.plan && advance(s.plan) }
    case 'agentStart':
      return { ...s, agents: [...s.agents.filter(a => a.id !== c.agent.id), c.agent] }
    case 'agentEnd':
      return { ...s, agents: s.agents.filter(a => a.id !== c.id) }
    case 'usage':
      return { ...s, context: c.context ?? s.context, costUsd: c.costUsd ?? s.costUsd }
    case 'seen':
      return { ...to(s, c.status, c.at), ...(c.status === 'done' && { agents: [] }) }
    case 'end':
      return { ...to(s, 'closed', c.at), agents: [] }
  }
}

/** Each event comes from its own small program, so an older one can arrive after a newer one. */
const isLate = (s: Session, at: number) => at < s.statusAt

function to(s: Session, status: Status, at: number): Session {
  if (isLate(s, at)) return { ...s }
  return {
    ...s,
    status,
    statusAt: s.status === status ? s.statusAt : at,
    ask: status === 'waiting' ? s.ask : undefined,
    now: status === 'done' || status === 'closed' ? undefined : s.now,
  }
}

function addFile(s: Session, file: FileChange): Session {
  return {
    ...s,
    files: [file, ...s.files.filter(f => f.path !== file.path)].slice(0, MAX_FILES),
    touched: s.touched.includes(file.path) ? s.touched : [...s.touched, file.path],
    added: s.added + file.added,
    removed: s.removed + file.removed,
  }
}

/** After /clear a new session has the address of the old one, so the one that did something last is meant. */
function hear(sessions: Session[], me: Session, { from, at }: { from: string; at: number }): Heard[] | undefined {
  const sender = sessions.filter(s => s.address === from && s.id !== me.id).sort((a, b) => b.lastEventAt - a.lastEventAt)[0]
  return sender ? [{ from: sender.id, at }, ...(me.heard ?? []).filter(h => h.from !== sender.id)] : me.heard
}

function setItem(plan: PlanItem[], c: { id: string; text?: string; state: PlanItem['state'] }): PlanItem[] {
  if (plan.some(p => p.id === c.id)) return plan.map(p => (p.id === c.id ? { ...p, text: c.text ?? p.text, state: c.state } : p))
  return c.text ? [...plan, { id: c.id, text: c.text, state: c.state }] : plan
}

function advance(plan: PlanItem[]): PlanItem[] {
  const doing = plan.findIndex(p => p.state === 'doing')
  const next = plan.findIndex((p, i) => i > doing && p.state === 'todo')
  return plan.map((p, i) => (i === doing ? { ...p, state: 'done' } : i === next ? { ...p, state: 'doing' } : p))
}

function mergeLimits(old: State['limits'], fresh: State['limits']): State['limits'] {
  return [...old.map(l => fresh.find(f => f.kind === l.kind) ?? l), ...fresh.filter(f => !old.some(l => l.kind === f.kind))]
}
