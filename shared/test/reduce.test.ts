import { describe, expect, test } from 'vitest'
import { EMPTY, expire, reduce } from '../src/index'
import type { ChangeBody, FileChange, State } from '../src/index'

const MINUTE = 60_000
const file = (path: string, added = 1, removed = 0): FileChange => ({
  path, added, removed, at: 0, patch: [{ sign: '+', text: 'x' }],
})
const edited = (path: string, added = 1, removed = 0): ChangeBody => ({
  type: 'stepEnd', ok: true, step: { kind: 'edit', target: path }, file: file(path, added, removed),
})
/** Plays changes one second apart, the first at 1000. */
function play(bodies: ChangeBody[], from: State = EMPTY, session = 'a'): State {
  return bodies.reduce((s, b, i) => reduce(s, { session, at: (i + 1) * 1000, name: 'shop', app: 'terminal', ...b }), from)
}
const one = (bodies: ChangeBody[], from?: State) => play(bodies, from).sessions[0]!

describe('a normal turn', () => {
  test('a new session is idle and has no title', () => {
    expect(one([{ type: 'start' }])).toMatchObject({ id: 'a', name: 'shop', app: 'terminal', title: '', status: 'done', startedAt: 1000 })
  })

  test('a prompt becomes the title and starts the work', () => {
    expect(one([{ type: 'start' }, { type: 'prompt', text: 'Add a map' }])).toMatchObject({ title: 'Add a map', status: 'working', statusAt: 2000 })
  })

  test('a prompt with no words from the user keeps the old title', () => {
    expect(one([{ type: 'prompt', text: 'Add a map' }, { type: 'prompt', text: '' }]).title).toBe('Add a map')
  })

  test('the current step is shown while it runs', () => {
    expect(one([{ type: 'prompt', text: 'x' }, { type: 'step', step: { kind: 'read', target: 'a.ts' } }]).now).toEqual({ kind: 'read', target: 'a.ts' })
  })

  test('the end of the turn keeps the last words', () => {
    const s = one([{ type: 'prompt', text: 'x' }, { type: 'says', text: 'All done' }, { type: 'turnEnd' }])
    expect(s).toMatchObject({ status: 'done', says: 'All done', statusAt: 3000 })
    expect(s.now).toBeUndefined()
  })

  test('statusAt stays while the status stays', () => {
    expect(one([{ type: 'prompt', text: 'x' }, { type: 'working' }, { type: 'step', step: { kind: 'run', target: 'ls' } }]).statusAt).toBe(1000)
  })
})

describe('files', () => {
  test('line counts add up over the session', () => {
    expect(one([edited('a.ts', 5, 2), edited('a.ts', 3, 1)])).toMatchObject({ added: 8, removed: 3 })
  })

  test('the same file is listed once, with its newest edit', () => {
    const s = one([edited('a.ts', 5), edited('b.ts', 1), edited('a.ts', 9)])
    expect(s.files.map(f => [f.path, f.added])).toEqual([['a.ts', 9], ['b.ts', 1]])
  })

  test('only 20 files are kept but every file is counted', () => {
    const s = one(Array.from({ length: 25 }, (_, i) => edited(`f${i}.ts`)))
    expect(s.files).toHaveLength(20)
    expect(s.files[0]!.path).toBe('f24.ts')
    expect(s.touched).toHaveLength(25)
  })

  test('a file that a command changed is listed like any edit, and the command stays the current step', () => {
    const s = one([{ type: 'step', step: { kind: 'run', target: 'python fix.py' } }, { type: 'file', file: file('a.ts', 2, 1) }, { type: 'file', file: file('b.ts') }])
    expect(s).toMatchObject({ added: 3, removed: 1, touched: ['a.ts', 'b.ts'], now: { target: 'python fix.py' } })
    expect(s.files.map(f => f.path)).toEqual(['b.ts', 'a.ts'])
  })

  test('a failed step changes no file', () => {
    expect(one([{ ...edited('a.ts'), ok: false } as ChangeBody]).files).toEqual([])
  })
})

describe('waiting for the user', () => {
  const ask: ChangeBody = { type: 'ask', ask: { kind: 'question', text: 'Which name?', tool: 'AskUserQuestion' } }

  test.each([['before', [ask, { type: 'waiting' }]], ['after', [{ type: 'waiting' }, ask]]] as [string, ChangeBody[]][])(
    'shows the question when it arrives %s the waiting status', (_, bodies) => {
      expect(one([{ type: 'prompt', text: 'x' }, ...bodies])).toMatchObject({ status: 'waiting', ask: { text: 'Which name?' } })
    })

  test('a question that nobody had to answer does not mean waiting', () => {
    expect(one([{ type: 'prompt', text: 'x' }, ask]).status).toBe('working')
  })

  test('the answer clears the question', () => {
    const s = one([{ type: 'prompt', text: 'x' }, ask, { type: 'waiting' }, { type: 'working' }])
    expect(s.status).toBe('working')
    expect(s.ask).toBeUndefined()
  })

  test('the end of the asked tool also counts as the answer', () => {
    const s = one([ask, { type: 'waiting' }, { type: 'stepEnd', ok: true, tool: 'AskUserQuestion', step: { kind: 'other', target: '' } }])
    expect(s.status).toBe('working')
  })

  test('another tool that finishes at the same time does not hide the question', () => {
    const s = one([ask, { type: 'waiting' }, { ...edited('a.ts'), tool: 'Edit' } as ChangeBody])
    expect(s).toMatchObject({ status: 'waiting', ask: { text: 'Which name?' } })
    expect(s.files).toHaveLength(1)
  })
})

describe('sub-agents', () => {
  const start: ChangeBody = { type: 'agentStart', agent: { id: 'x1', type: 'Explore' } }

  test('are listed until they end', () => {
    expect(one([start]).agents).toEqual([{ id: 'x1', type: 'Explore' }])
    expect(one([start, { type: 'agentEnd', id: 'x1' }]).agents).toEqual([])
  })

  test('the end of an agent that never started changes nothing', () => {
    expect(one([start, { type: 'agentEnd', id: 'other' }]).agents).toHaveLength(1)
  })

  test('a turn that ends with an agent still running is not done yet', () => {
    const bodies: ChangeBody[] = [{ type: 'prompt', text: 'x' }, start, { type: 'turnEnd' }]
    expect(one(bodies).status).toBe('working')
    expect(one([...bodies, { type: 'idle' }])).toMatchObject({ status: 'done', agents: [] })
  })

  test('their steps do not replace the main step', () => {
    const s = one([{ type: 'step', step: { kind: 'agent', target: 'Explore' } }, { type: 'step', agent: 'x1', step: { kind: 'read', target: 'a.ts' } }])
    expect(s.now!.kind).toBe('agent')
  })
})

describe('the step list', () => {
  const plan: ChangeBody = { type: 'plan', items: [{ text: 'one', state: 'doing' }, { text: 'two', state: 'todo' }] }
  const states = (b: ChangeBody[]) => one(b).plan?.map(p => p.state)

  test('advance finishes one step and starts the next', () => {
    expect(states([plan, { type: 'planAdvance' }])).toEqual(['done', 'doing'])
    expect(states([plan, { type: 'planAdvance' }, { type: 'planAdvance' }])).toEqual(['done', 'done'])
  })

  test('single steps can be added and finished by id', () => {
    const s = one([{ type: 'planItem', id: '1', text: 'one', state: 'todo' }, { type: 'planItem', id: '1', state: 'done' }])
    expect(s.plan).toEqual([{ id: '1', text: 'one', state: 'done' }])
  })

  test('a finished list goes away with the next prompt, an unfinished one stays', () => {
    expect(states([plan, { type: 'planAdvance' }, { type: 'planAdvance' }, { type: 'prompt', text: 'next' }])).toBeUndefined()
    expect(states([plan, { type: 'prompt', text: 'go on' }])).toEqual(['doing', 'todo'])
  })
})

describe('sessions known only from a list', () => {
  const seen = (status: 'working' | 'waiting' | 'done'): ChangeBody => ({ type: 'seen', status, startedAt: 5 })

  test('get a card that says so, until they send something themselves', () => {
    expect(one([seen('working')])).toMatchObject({ name: 'shop', status: 'working', seenOnly: true, startedAt: 5 })
    expect(one([seen('working'), seen('done')])).toMatchObject({ status: 'done', seenOnly: true })
    expect(one([seen('working'), { type: 'prompt', text: 'x' }]).seenOnly).toBeUndefined()
  })

  test('the list can correct a status but keeps everything else', () => {
    const s = one([{ type: 'start' }, { type: 'prompt', text: 'x' }, edited('a.ts'), { type: 'agentStart', agent: { id: 'x1', type: 'Explore' } }, seen('done')])
    expect(s).toMatchObject({ status: 'done', title: 'x', touched: ['a.ts'], agents: [], startedAt: 1000 })
    expect(s.seenOnly).toBeUndefined()
  })

  test('being on the list is not activity', () => {
    expect(one([{ type: 'prompt', text: 'x' }, seen('working')]).lastEventAt).toBe(1000)
  })
})

describe('sessions that come and go', () => {
  test('a session first seen in the middle still gets a usable card', () => {
    expect(one([{ type: 'step', step: { kind: 'run', target: 'npm test' } }])).toMatchObject({ name: 'shop', title: '', status: 'working', startedAt: 1000 })
  })

  test('resume brings the same session back with its files', () => {
    const s = play([{ type: 'prompt', text: 'x' }, edited('a.ts'), { type: 'end' }, { type: 'start' }])
    expect(s.sessions).toHaveLength(1)
    expect(s.sessions[0]).toMatchObject({ status: 'done', title: 'x' })
    expect(s.sessions[0]!.files).toHaveLength(1)
  })

  test('a late message does not reopen a closed session', () => {
    expect(one([{ type: 'end' }, { type: 'idle' }, { type: 'usage', costUsd: 1 }])).toMatchObject({ status: 'closed', costUsd: 1 })
  })

  test('a status that arrives late does not replace a newer one', () => {
    const now = play([{ type: 'prompt', text: 'x' }, { type: 'step', step: { kind: 'run', target: 'ls' } }, { type: 'turnEnd' }])
    const late = reduce(now, { session: 'a', at: 2500, type: 'step', step: { kind: 'run', target: 'ls' } })
    expect(late.sessions[0]).toMatchObject({ status: 'done', statusAt: 3000 })
    expect(late.sessions[0]!.now).toBeUndefined()
  })

  test('a fork that tells its parent late is still linked', () => {
    expect(one([{ type: 'start' }, { type: 'start', parentId: 'p' }, { type: 'prompt', text: 'x' }])).toMatchObject({ parentId: 'p', status: 'working' })
  })

  test('the name does not change when the AI moves to another folder', () => {
    const s = reduce(play([{ type: 'start' }]), { session: 'a', at: 5000, name: 'src', type: 'working' })
    expect(s.sessions[0]!.name).toBe('shop')
  })

  test('the id in the app stays known after changes that do not name it', () => {
    const named = reduce(EMPTY, { session: 'a', at: 1000, app: 'desktop', idInApp: 'local_9f1c', type: 'start' })
    expect(one([{ type: 'prompt', text: 'Add a map' }], named)).toMatchObject({ idInApp: 'local_9f1c', title: 'Add a map' })
  })

  test('sessions do not mix', () => {
    const s = play([{ type: 'prompt', text: 'B' }], play([{ type: 'prompt', text: 'A' }]), 'b')
    expect(s.sessions.map(x => x.title)).toEqual(['A', 'B'])
  })

  test('closed sessions leave after 10 minutes, silent ones after 7 days', () => {
    const closed = play([{ type: 'end' }]), open = play([{ type: 'prompt', text: 'x' }])
    expect(expire(closed, 1000 + 9 * MINUTE).sessions).toHaveLength(1)
    expect(expire(closed, 1001 + 10 * MINUTE).sessions).toHaveLength(0)
    expect(expire(open, 1000 + 6 * 24 * 60 * MINUTE).sessions).toHaveLength(1)
    expect(expire(open, 1001 + 7 * 24 * 60 * MINUTE).sessions).toHaveLength(0)
  })

  test('expire returns the same state when nothing left', () => {
    const s = play([{ type: 'prompt', text: 'x' }])
    expect(expire(s, 2000)).toBe(s)
  })
})

describe('usage', () => {
  test('limits belong to the account, so the newest value wins', () => {
    const s = play([
      { type: 'usage', limits: [{ kind: 'five_hour', percentUsed: 10 }, { kind: 'seven_day', percentUsed: 5 }] },
      { type: 'usage', limits: [{ kind: 'five_hour', percentUsed: 12 }] },
    ])
    expect(s.limits).toEqual([{ kind: 'five_hour', percentUsed: 12 }, { kind: 'seven_day', percentUsed: 5 }])
  })

  test('a report without context keeps the last known context', () => {
    expect(one([{ type: 'usage', context: { percent: 6, tokens: 9 } }, { type: 'usage', costUsd: 2 }])).toMatchObject({ context: { percent: 6 }, costUsd: 2 })
  })
})

test('the old state is never changed', () => {
  const before = play([{ type: 'prompt', text: 'x' }, edited('a.ts'), { type: 'plan', items: [{ text: 'one', state: 'doing' }] }])
  const copy = structuredClone(before)
  play([edited('a.ts', 9), { type: 'planAdvance' }, { type: 'agentStart', agent: { id: 'z', type: 'q' } }, { type: 'end' }], before)
  expect(before).toEqual(copy)
})

describe('sessions that write to each other', () => {
  const at = (session: string, at: number, body: ChangeBody, address = 'to-' + session) => ({ session, at, name: session, address, ...body })
  const open = (...ids: string[]) => ids.reduce((s, id, i) => reduce(s, at(id, i + 1, { type: 'start' })), EMPTY)
  const get = (s: State, id: string) => s.sessions.find(x => x.id === id)!

  test('the one that got a message knows from whom, and the newest counts', () => {
    let s = reduce(open('a', 'b', 'c'), at('b', 100, { type: 'message', from: 'to-a' }))
    s = reduce(s, at('b', 200, { type: 'message', from: 'to-c' }))
    s = reduce(s, at('b', 300, { type: 'message', from: 'to-a' }))
    expect(get(s, 'b')).toMatchObject({ heard: [{ from: 'a', at: 300 }, { from: 'c', at: 200 }], lastEventAt: 300 })
    expect(get(s, 'a').heard).toBeUndefined()
  })

  test('a message from somewhere unknown, or from itself, leaves no trace', () => {
    for (const from of ['to-z', 'to-b']) expect(get(reduce(open('a', 'b'), at('b', 100, { type: 'message', from })), 'b').heard).toBeUndefined()
  })

  test('after /clear the address belongs to the new session', () => {
    let s = reduce(open('a', 'b'), at('a', 50, { type: 'end' }))
    s = reduce(s, at('a2', 60, { type: 'start' }, 'to-a'))
    s = reduce(s, at('b', 100, { type: 'message', from: 'to-a' }))
    expect(get(s, 'b').heard).toEqual([{ from: 'a2', at: 100 }])
  })
})
