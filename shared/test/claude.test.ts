import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { EMPTY, fromClaude, MAX_SAYS, parentOf, reduce, userWords } from '../src/index'
import type { Change, Session, State } from '../src/index'

/** Real events, recorded from Claude Code 2.1.358 and cleaned by scripts/scrub-fixtures.mjs. */
function replay(name: string) {
  const events = readFileSync(new URL(`./fixtures/${name}.jsonl`, import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l))
  let state: State = EMPTY
  const seen: Session[] = [], changes: Change[] = []
  for (const { at, data } of events) for (const c of fromClaude(data, at)) {
    changes.push(c)
    state = reduce(state, c)
    seen.push(state.sessions[0]!)
  }
  return { state, last: seen.at(-1)!, seen, changes }
}
const hook = (hook_event_name: string, rest: object = {}) => fromClaude({ session_id: 'a', cwd: 'C:\\work\\shop', hook_event_name, ...rest }, 1)
const bash = (command: string, tool_response: object = { stdout: '' }) => hook('PostToolUse', { tool_name: 'Bash', tool_input: { command }, tool_response })[0]

describe('recorded sessions', () => {
  test.each(['terminal', 'vscode', 'desktop'] as const)('%s: waits with the real question, then finishes', app => {
    const { last, seen, state } = replay(app)
    expect(state.sessions).toHaveLength(1)
    expect(last).toMatchObject({ app, name: 'client-check', status: 'done', model: 'claude-opus-5-6', agents: [] })
    expect(last.title).toMatch(/^ใช้ AskUserQuestion ถามผม/)
    expect(last.says).toMatch(/hello\.md/)
    expect(last.files).toMatchObject([{ path: 'hello.md', added: 1, removed: 0, patch: [{ sign: '+', text: 'hello' }] }])
    const waits = seen.filter(s => s.status === 'waiting')
    expect(waits.length).toBeGreaterThan(0)
    expect(waits.at(-1)!.ask).toMatchObject({ kind: 'question', text: expect.stringMatching(/^จะตั้งชื่อไฟล์/) })
  })

  test('desktop: the app\'s own plan becomes the step list', () => {
    const plans = replay('desktop').seen.flatMap(s => (s.plan ? [s.plan.map(p => p.state).join()] : []))
    expect([...new Set(plans)]).toEqual(['doing,todo', 'done,doing'])
  })

  test('terminal: usage reaches the session and the account', () => {
    const { last, state } = replay('terminal')
    expect(last).toMatchObject({ context: { percent: 6 }, costUsd: 0.25 })
    expect(state.limits.map(l => [l.kind, l.percentUsed])).toEqual([['five_hour', 42], ['seven_day', 17]])
  })

  test('headless: a failing test, a fix, a passing test, a sub-agent and the end', () => {
    const { last, seen, changes } = replay('headless')
    expect(changes.flatMap(c => (c.type === 'stepEnd' && c.step.kind === 'test' ? [c.ok] : []))).toEqual([false, true])
    const closed = seen.find(s => s.status === 'closed')!
    expect(closed).toMatchObject({ app: 'headless', touched: ['sum.js', 'sum.test.js'] })
    expect(closed.files[0]).toMatchObject({ path: 'sum.js', added: 1, removed: 1 })
    // The recording goes on: the same session was resumed and got a new prompt.
    expect(last).toMatchObject({ id: closed.id, status: 'working', files: closed.files })
    expect(last.title).not.toBe(closed.title)
    expect(seen.some(s => s.agents[0]?.type === 'Explore')).toBe(true)
    expect(seen.some(s => s.status === 'waiting')).toBe(false)
  })
})

describe('the words of the user', () => {
  test.each([
    ['<browser_instruction># System text</browser_instruction>\nAdd a map', 'Add a map'],
    ['<system-reminder>a</system-reminder><ide_opened_file>b</ide_opened_file> Fix it', 'Fix it'],
    ['Fix it\n<system-reminder>a\nb</system-reminder>', 'Fix it'],
    ['<task-notification><task-id>1</task-id></task-notification>', ''],
    ['[SYSTEM NOTIFICATION - NOT USER INPUT]\nA task ended', ''],
    ['Why does <div>hello</div> not center?', 'Why does <div>hello</div> not center?'],
    ['  two\n\n  lines ', 'two lines'],
    ['/starminal:open', ''],
    ['/review the map', '/review the map'],
  ])('%j', (prompt, words) => expect(userWords(prompt)).toBe(words))
})

describe('commands', () => {
  test.each([
    ['npm test', 'test'], ['cd web && npm run test -- --run', 'test'], ['npx vitest run', 'test'], ['CI=1 pytest -q', 'test'],
    ['flutter test test/a_test.dart', 'test'], ['python -m unittest', 'test'], ['node sum.test.js', 'test'],
    ['npm install vitest', 'run'], ['cat jest.config.js', 'run'], ['git commit -m "npm test"', 'run'],
  ])('%s is a %s step', (command, kind) => expect(bash(command)).toMatchObject({ type: 'stepEnd', step: { kind } }))

  test('the folder change in front is not shown', () => {
    expect(bash('cd "C:/work/shop" && npm run dev')).toMatchObject({ step: { target: 'npm run dev' } })
  })

  test('secrets in a command are not shown', () => {
    expect(bash('API_KEY=abc npm start')).toMatchObject({ step: { target: 'API_KEY=••• npm start' } })
  })

  test('tests that failed behind a pipe still count as failed', () => {
    expect(bash('npm test 2>&1 | tail -5', { stdout: 'Tests  2 failed | 11 passed (13)' })).toMatchObject({ ok: false })
    expect(bash('npm test 2>&1 | tail -5', { stdout: 'Tests  13 passed (13)\n0 failed' })).toMatchObject({ ok: true })
  })

  test('tests that were stopped or still run have no result', () => {
    const stopped = hook('PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'npm test' }, is_interrupt: true })
    expect(stopped).toMatchObject([{ type: 'stepEnd', step: { kind: 'run' } }])
    expect(bash('npm test', { backgroundTaskId: 'x' })).toMatchObject({ step: { kind: 'run' } })
  })
})

describe('edits', () => {
  const edit = (file_path: string, tool_response: object, tool_name = 'Edit') =>
    hook('PostToolUse', { tool_name, tool_input: { file_path }, tool_response })[0] as Extract<Change, { type: 'stepEnd' }>

  test('two places in one edit are kept apart', () => {
    const f = edit('C:\\work\\shop\\src\\a.ts', { structuredPatch: [{ lines: ['-a', '+b'] }, { lines: [' c', '+d', '\\ No newline at end of file'] }] }).file!
    expect(f).toMatchObject({ path: 'src/a.ts', added: 2, removed: 1 })
    expect(f.patch.map(l => l.sign + l.text)).toEqual(['-a', '+b', ' ⋯', ' c', '+d'])
  })

  test('a long new file is cut, but its lines are all counted', () => {
    const content = Array.from({ length: 1000 }, (_, i) => `line ${i}`).join('\n') + '\n'
    const f = edit('/x/big.ts', { type: 'create', content, structuredPatch: [] }, 'Write').file!
    expect(f).toMatchObject({ path: '/x/big.ts', added: 1000, cut: true })
    expect(f.patch).toHaveLength(400)
  })

  test('the content of a secret file is never kept', () => {
    const c = edit('C:\\work\\shop\\.env\\dev.json', { type: 'create', content: 'KEY=abc', structuredPatch: [] }, 'Write')
    expect(c.file).toMatchObject({ path: '.env/dev.json', added: 1, patch: [], hidden: true })
    expect(JSON.stringify(c)).not.toContain('abc')
  })
})

test('permission for a command shows the command', () => {
  expect(hook('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'npm install leaflet' } }))
    .toMatchObject([{ type: 'ask', ask: { kind: 'permission', text: 'npm install leaflet', tool: 'Bash' } }])
})

test('a question for the user means waiting at once, a permission may still be given without them', () => {
  const kinds = (tool_name: string, tool_input: object = {}) => hook('PermissionRequest', { tool_name, tool_input }).map(c => c.type)
  expect(kinds('AskUserQuestion', { questions: [{ question: 'Which name?' }] })).toEqual(['ask', 'waiting'])
  expect(kinds('ExitPlanMode')).toEqual(['ask', 'waiting'])
  expect(kinds('Bash', { command: 'ls' })).toEqual(['ask'])
})

describe('files that a shell command changed', () => {
  const run = (bashEditDiff: object, command = 'python fix.py') => fromClaude({
    session_id: 'a', cwd: 'C:\\work\\shop', hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, tool_response: { stdout: '', bashEditDiff },
  }, 7)

  test('each one counts as an edit, after the command itself', () => {
    const [step, changed, created, gone, ...rest] = run({
      files: [
        { filePath: 'C:\\work\\shop\\src\\a.ts', hunks: [{ lines: [' one', '-two', '+TWO'] }] },
        { filePath: 'C:\\work\\shop\\n.txt', hunks: [{ lines: ['+new', '\\ No newline at end of file'] }], created: true },
        { filePath: 'C:\\work\\shop\\old.txt', hunks: [{ lines: ['-x'] }], deleted: true },
      ], moreFiles: 0,
    })
    expect(step).toMatchObject({ type: 'stepEnd', step: { kind: 'run', target: 'python fix.py' } })
    expect(changed).toMatchObject({ session: 'a', at: 7, type: 'file', file: { path: 'src/a.ts', at: 7, added: 1, removed: 1, patch: [{ sign: ' ', text: 'one' }, { sign: '-', text: 'two' }, { sign: '+', text: 'TWO' }] } })
    expect(created).toMatchObject({ type: 'file', file: { path: 'n.txt', added: 1, removed: 0, patch: [{ sign: '+', text: 'new' }] } })
    expect(gone).toMatchObject({ type: 'file', file: { path: 'old.txt', added: 0, removed: 1 } })
    expect(rest).toEqual([])
  })

  test('a secret file keeps its content to itself', () => {
    const changes = run({ files: [{ filePath: 'C:\\work\\shop\\.env', hunks: [{ lines: ['+KEY=abc123'] }] }] })
    expect(changes[1]).toMatchObject({ type: 'file', file: { path: '.env', hidden: true, patch: [] } })
    expect(JSON.stringify(changes)).not.toContain('abc123')
  })

  test.each([[{}], [{ files: 'x' }], [{ files: [null, {}, { filePath: 'a' }, { filePath: 'b', hunks: [{}] }], unavailable: true }]])('%j gives no files', diff => {
    expect(run(diff).filter(c => c.type === 'file')).toEqual([])
  })
})

describe('a forked session', () => {
  const line = (sessions: object[]) => JSON.stringify({ type: 'derived-from', v: 1, sessionId: 'c', sessions })
  const file = (...lines: string[]) => ['{"type":"mode","mode":"normal"}', ...lines, '{"type":"user"}'].join('\n')

  test('came from the last fork in its file', () => {
    expect(parentOf(file(line([{ id: 'x', via: 'subprocess', started: 'a' }, { id: 'a', via: 'fork' }, { id: 'b', via: 'fork' }, { id: 'x', via: 'subprocess', started: 'c' }])))).toBe('b')
  })

  test.each([
    ['no such line', file()],
    ['only other origins', file(line([{ id: 'x', via: 'subprocess' }]))],
    ['a line that was cut', file().slice(0, 20) + '\n' + line([{ id: 'a', via: 'fork' }]).slice(0, -5)],
    ['an unexpected shape', '{"type":"derived-from","sessions":"a"}\n{"type":"derived-from","sessions":[null,{"via":"fork"}]}'],
    ['an empty file', ''],
  ])('has no known parent with %s', (_, text) => expect(parentOf(text)).toBeUndefined())

  test('tells its parent with the first prompt', () => {
    expect(hook('SessionStart', { _parent: 'p' })).toMatchObject([{ type: 'start', parentId: 'p' }])
    expect(hook('UserPromptSubmit', { prompt: 'Go', _parent: 'p' })).toMatchObject([{ type: 'start', parentId: 'p' }, { type: 'prompt', text: 'Go' }])
    expect(hook('UserPromptSubmit', { prompt: 'Go' })).toHaveLength(1)
  })
})

describe('a message from another session', () => {
  const from = (address: string, text = 'The column is tenant_id now.') => `<cross-session-message from="uds:${address}" from-name="api" from-mode="prompting">\n${text}\n</cross-session-message>`

  test.each([['Windows', '\\\\.\\pipe\\LOCAL\\cc-msg-1f'], ['macOS and Linux', '/tmp/cc-socks-501/cc-msg-1f']])('says who wrote, but never what, on %s', (_, address) => {
    const changes = hook('UserPromptSubmit', { prompt: from(address) })
    expect(changes).toMatchObject([{ type: 'prompt', text: '' }, { type: 'message', from: 'cc-msg-1f' }])
    expect(JSON.stringify(changes)).not.toContain('tenant_id')
    // The sender tells the same address with everything it does.
    expect(hook('Stop', { _client: { entrypoint: 'cli', address } })[0]).toMatchObject({ address: 'cc-msg-1f' })
  })

  test('two that arrive together both count', () => {
    expect(hook('UserPromptSubmit', { prompt: from('/a/x') + '\n' + from('/a/y') }).filter(c => c.type === 'message')).toMatchObject([{ from: 'x' }, { from: 'y' }])
  })

  test('is not what the user pasted into a question', () => {
    expect(hook('UserPromptSubmit', { prompt: 'What is this? ' + from('/a/x') })).toMatchObject([{ type: 'prompt', text: 'What is this?' }])
  })

  test('nothing is told about the address where there is none', () => {
    expect(hook('Stop', { _client: { entrypoint: 'cli' } })[0]).not.toHaveProperty('address')
  })
})

test('a key reaches the page from nowhere', () => {
  const key = 'AKIA' + 'FAKEFAKEFAKE1234', seen = JSON.stringify([
    hook('UserPromptSubmit', { prompt: `Use ${key}` }),
    hook('PreToolUse', { tool_name: 'Bash', tool_input: { command: `echo ${key}` } }),
    hook('PreToolUse', { tool_name: 'Grep', tool_input: { pattern: key } }),
    hook('PreToolUse', { tool_name: 'WebFetch', tool_input: { url: `https://x.dev/?q=${key}` } }),
    hook('PreToolUse', { tool_name: 'Agent', tool_input: { description: `Try ${key}` } }),
    hook('PreToolUse', { tool_name: 'TodoWrite', tool_input: { todos: [{ content: `Remove ${key}`, status: 'pending' }] } }),
    hook('TaskCreated', { task_id: '1', task_subject: `Remove ${key}` }),
    hook('PermissionRequest', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: `Is it ${key}?` }] } }),
    hook('PostToolUse', { tool_name: 'Write', tool_input: { file_path: 'a.ts', content: `const k = "${key}"` }, tool_response: {} }),
    hook('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: 'a.ts' }, tool_response: { structuredPatch: [{ lines: [`-const k = "${key}"`, '+const k = read()'] }] } }),
    hook('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'x' }, tool_response: { bashEditDiff: { files: [{ filePath: 'a.ts', hunks: [{ lines: [`+const k = "${key}"`] }] }] } } }),
    hook('Stop', { last_assistant_message: `It is ${key}` }),
  ])
  expect(seen).not.toContain(key)
  expect(seen.match(/•••/g)!.length).toBeGreaterThanOrEqual(12)
})

test('a key at the end of what is kept of a long line is not cut in half', () => {
  const key = 'AIza' + 'FAKEfakeFAKEfakeFAKEfakeFAKEfake123'
  const [change] = hook('PostToolUse', { tool_name: 'Write', tool_input: { file_path: 'a.ts', content: ' '.repeat(385) + key }, tool_response: {} })
  expect(JSON.stringify(change)).not.toContain('AIzaFAKE')
})

test('the id that the app itself gave the session is told, where there is one', () => {
  expect(hook('Stop', { _client: { entrypoint: 'claude-desktop', idInApp: 'local_9f1c' } })[0]).toMatchObject({ app: 'desktop', idInApp: 'local_9f1c' })
  expect(hook('Stop', { _client: { entrypoint: 'cli' } })[0]).not.toHaveProperty('idInApp')
})

test('an interrupted turn is idle, a failed one says why', () => {
  expect(hook('Interrupt', { reason: 'stop' })).toMatchObject([{ type: 'idle' }])
  expect(hook('StopFailure', { error: 'rate_limit', error_details: 'Too many requests' })).toMatchObject([{ type: 'says', text: 'Too many requests' }, { type: 'turnEnd' }])
})

test('the last words are kept whole, with their lines, but without passwords', () => {
  const words = (text: string) => (hook('Stop', { last_assistant_message: text })[0] as { text: string }).text
  expect(words('\n## Done\r\n\r\n- one\n  - two  \n')).toBe('## Done\n\n- one\n  - two')
  expect(words('x'.repeat(3000))).toHaveLength(3000)
  expect(words('x'.repeat(90_000))).toHaveLength(MAX_SAYS)
  expect(words('Set API_KEY=abc123 first')).toBe('Set API_KEY=••• first')
})

test('events that are unknown or broken are ignored', () => {
  expect(hook('SomethingNew')).toEqual([])
  expect(fromClaude({}, 1)).toEqual([])
  expect(() => hook('PostToolUse', { tool_name: 'Edit' })).not.toThrow()
  expect(() => hook('session.measure', { e: null })).not.toThrow()
})
