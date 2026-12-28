/** Everything the page knows. No field here belongs to one AI tool. */

export type Tool = 'claude-code'
export type App = 'terminal' | 'vscode' | 'desktop' | 'headless' | 'unknown'
export type Status = 'working' | 'waiting' | 'done' | 'closed'

export type StepKind = 'read' | 'edit' | 'run' | 'test' | 'agent' | 'other'
export type Step = { kind: StepKind; target: string }

export type Line = { sign: '+' | '-' | ' '; text: string }
/** The text of a line that stands for the lines left out between two parts of a file. */
export const GAP = '⋯'
/** The longest answer of a session that is kept. */
export const MAX_SAYS = 20_000

/** The newest edit of one file. `added` and `removed` count this edit, not the whole session. */
export type FileChange = {
  path: string
  added: number
  removed: number
  patch: Line[]
  at: number
  /** The patch was too long, so only its first lines are here. */
  cut?: boolean
  /** The file may hold secrets, so its content was never kept. */
  hidden?: boolean
}

export type Ask = { kind: 'question' | 'permission' | 'other'; text: string; tool?: string }
export type PlanItem = { id?: string; text: string; state: 'todo' | 'doing' | 'done' }
export type Agent = { id: string; type: string }
export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

/** Fields marked `?` can be missing. The page must look right without them. */
export type Session = {
  id: string
  tool: Tool
  app: App
  /** Folder name. */
  name: string
  /** The newest prompt, or '' before the first one. */
  title: string
  status: Status
  /** When `status` last changed. */
  statusAt: number
  startedAt: number
  lastEventAt: number
  /** What the session waits for. */
  ask?: Ask
  now?: Step
  /** The newest thing the AI said. */
  says?: string
  plan?: PlanItem[]
  /** Newest first, at most `MAX_FILES`. */
  files: FileChange[]
  /** Every path edited so far, so the count stays right after `files` drops old ones. */
  touched: string[]
  added: number
  removed: number
  /** Sub-agents running now. */
  agents: Agent[]
  context?: { percent: number; tokens: number }
  costUsd?: number
  model?: string
  parentId?: string
  /** Where other sessions send what they write to this one. */
  address?: string
  /** The id that its app gave it, where that is not the one of the AI tool. A link to the session in that app needs it. */
  idInApp?: string
  /** Who wrote to this session and when, the newest first and each once. What they wrote is not kept. */
  heard?: Heard[]
  /** Only its name and status are known: it was open before it could send anything itself. */
  seenOnly?: true
}

export type Heard = { from: string; at: number }
export type State = { sessions: Session[]; limits: Limit[] }

/**
 * What became of the wish to see the window of a session. `blinks` means that the system kept it behind the others,
 * and `tabs` that its app is in front but may show another window or tab.
 */
export type Found = 'front' | 'blinks' | 'tabs' | 'lost'

/** One thing that happened. Each AI tool has an adapter that turns its events into these. */
export type Change = {
  session: string
  at: number
  name?: string
  app?: App
  model?: string
  address?: string
  idInApp?: string
} & ChangeBody

export type ChangeBody =
  | { type: 'start'; parentId?: string }
  | { type: 'prompt'; text: string }
  | { type: 'step'; step: Step; agent?: string }
  | { type: 'stepEnd'; step: Step; ok: boolean; tool?: string; file?: FileChange; agent?: string }
  /** A file that something other than an edit step changed, such as a command. */
  | { type: 'file'; file: FileChange }
  | { type: 'ask'; ask: Ask }
  | { type: 'waiting' }
  | { type: 'working' }
  | { type: 'idle' }
  | { type: 'says'; text: string }
  /** Another session wrote to this one. `from` is the address of that session. */
  | { type: 'message'; from: string }
  | { type: 'turnEnd' }
  | { type: 'plan'; items: PlanItem[] }
  | { type: 'planItem'; id: string; text?: string; state: PlanItem['state'] }
  | { type: 'planAdvance' }
  | { type: 'agentStart'; agent: Agent }
  | { type: 'agentEnd'; id: string }
  | { type: 'usage'; context?: Session['context']; costUsd?: number; limits?: Limit[] }
  /** A list of open sessions shows this one. It says nothing about what the session did. */
  | { type: 'seen'; status: Exclude<Status, 'closed'>; startedAt?: number }
  | { type: 'end' }
