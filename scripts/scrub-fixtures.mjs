// Turns recorded events into test data with nothing personal in it.
// node scripts/scrub-fixtures.mjs <events.jsonl> <recorded folder>
import { readFileSync, writeFileSync } from 'node:fs'
import { userInfo } from 'node:os'

const [, , input, root] = process.argv
const names = { 'sdk-cli': 'headless', cli: 'terminal', 'claude-vscode': 'vscode', 'claude-desktop': 'desktop' }
const drop = ['transcript_path', 'agent_transcript_path', 'scratchpad_dir', 'prompt_id', 'context_window', 'effort', 'stop_hook_active', 'surfaces']
const keepFromResponse = ['type', 'filePath', 'content', 'structuredPatch', 'answers']
const folder = new RegExp(root.split(/[\\/]+/).filter(Boolean).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(?:\\\\\\\\|\\\\|/)+'), 'gi')

const events = readFileSync(input, 'utf8').trim().split('\n').map(l => JSON.parse(l))
const app = {}
for (const { data } of events) if (data._client) app[data.session_id] ??= names[data._client.entrypoint]

const out = {}
for (const { at, via, data } of events) {
  const name = app[data.session_id]
  // The terminal and VS Code runs were recorded twice, through the plugin and through project settings.
  if (!name || (via === '/project' && name !== 'desktop')) continue
  const d = { ...data, session_id: name, hook_event_name: data.hook_event_name.replace(/^mod\./, 'session.') }
  for (const k of drop) delete d[k]
  if (d.prompt) d.prompt = d.prompt.replace(/(<browser_instruction>)[\s\S]*(<\/browser_instruction>)/, '$1# System text the user never typed$2')
  if (d.tool_response) {
    d.tool_response = Object.fromEntries(Object.entries(d.tool_response).filter(([k]) => keepFromResponse.includes(k)))
    if (d.tool_name === 'Agent') delete d.tool_response.content
  }
  if (d.e?.rateLimits) {
    d.e = { context: d.e.context, cost: { usd: 0.25 }, rateLimits: d.e.rateLimits.map((l, i) => ({ kind: l.kind, percentUsed: [42, 17][i], resetsAt: '2026-01-05T12:00:00.000Z' })) }
  }
  ;(out[name] ??= []).push({ at, data: d })
}

for (const [name, list] of Object.entries(out)) {
  const text = list.map(x => JSON.stringify({ at: x.at - list[0].at, data: x.data })).join('\n').replace(folder, m => m[0] + (m.includes('\\') ? ':\\\\work' : ':/work')) + '\n'
  if (text.toLowerCase().includes(userInfo().username.toLowerCase())) throw new Error(`${name}: the user name is still in there`)
  writeFileSync(new URL(`../shared/test/fixtures/${name}.jsonl`, import.meta.url), text)
  console.log(name, list.length, 'events')
}
