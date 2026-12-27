import { EMPTY, reduce } from './reduce'
import type { App, Ask, Change, ChangeBody, FileChange, Line, State, Step } from './types'

/** Made-up sessions for designing the page. They go through the real reducer, so they behave like real ones. */

const MINUTE = 60_000
const STEP_EVERY = 4600
const STEP_TAKES = 1500

type Act = { kind: Step['kind']; target: string; code?: string[]; ok?: boolean; advance?: boolean }
type OldFile = { path: string; added: number; removed: number; code: string[]; hidden?: boolean }
type Sample = {
  id: string; name: string; app: App; title: string; startedAgo: number; parentId?: string
  plan?: string[]; planDone?: number; old?: OldFile[]; context?: number; cost?: number; agents?: string[]
  /** Minutes since the session began to wait, finished or closed. Missing means it is working. */
  waiting?: Ask & { ago: number }; done?: { ago: number; says: string }; closedAgo?: number
  script?: Act[]
}

const SAMPLES: Sample[] = [
  {
    id: 'dorm', name: 'dorm-finder', app: 'terminal', title: 'Put the dorm map on the home page, with a price filter', startedAgo: 26, context: 22, cost: 0.61,
    plan: ['Read the home page', 'Install the map', 'Pin the dorms', 'Add the price filter'], planDone: 1,
    old: [
      { path: 'lib/dorms.ts', added: 1, removed: 0, code: ['+ export const withPin = (d: Dorm) => ({ ...d, lat: d.geo[0], lng: d.geo[1] })'] },
      { path: 'src/Home.tsx', added: 2, removed: 1, code: ['- <Hero title={t.home} />', '+ <Hero title={t.home} compact />', '+ <DormMap dorms={dorms} />'] },
    ],
    waiting: { kind: 'permission', text: 'npm install leaflet', tool: 'Bash', ago: 4.2 },
  },
  {
    id: 'food', name: 'food-finder', app: 'terminal', title: 'Build a search by budget and distance, with tests', startedAgo: 72, context: 48, cost: 1.92,
    plan: ['Lay out the search page', 'Add the budget filter', 'Work out the distance from the user', 'Write the tests', 'Polish it on phones'], planDone: 2,
    old: [
      { path: 'src/pages/Results.tsx', added: 640, removed: 118, code: ['+ export function Results({ shops }: { shops: Shop[] }) {', '+   return ('] },
      { path: 'src/BudgetFilter.tsx', added: 2, removed: 0, code: ['+ <Slider min={50} max={800} step={10}', '+   value={budget} onChange={setBudget} />'] },
    ],
    script: [
      { kind: 'read', target: 'lib/geo.ts' },
      { kind: 'edit', target: 'lib/distance.ts', code: ['+ export function distanceKm(a: Point, b: Point) {', '+   const dLat = toRad(b.lat - a.lat)', '+   const dLng = toRad(b.lng - a.lng)', '+   return 2 * EARTH_KM * Math.asin(chord(a, b, dLat, dLng))', '+ }'] },
      { kind: 'edit', target: 'src/SearchPage.tsx', code: ['- const shops = useShops({ budget })', '+ const shops = useShops({ budget, near: position })', '+ const sorted = shops.sort((x, y) => x.km - y.km)'] },
      { kind: 'test', target: 'npm test distance', ok: false },
      { kind: 'edit', target: 'lib/distance.ts', code: ['  export function distanceKm(a: Point, b: Point) {', '+   if (!a || !b) return null', '    const dLat = toRad(b.lat - a.lat)'] },
      { kind: 'test', target: 'npm test distance', ok: true, advance: true },
    ],
  },
  {
    id: 'food-map', name: 'food-finder', app: 'terminal', parentId: 'food', title: 'Try it another way: search on a map, not in a list', startedAgo: 16, context: 51, cost: 0.5,
    old: [{ path: 'src/map/index.ts', added: 61, removed: 4, code: ["+ export { MapView } from './MapView'", "+ export { Pin } from './Pin'"] }],
    script: [
      {
        kind: 'edit', target: 'src/MapSearch.tsx', code: [
          "+ import { useState } from 'react'", "+ import { MapView, Pin } from './map'", "+ import { ShopCard } from './ShopCard'", '+',
          '+ export function MapSearch() {', '+   const [box, setBox] = useState(BANGKOK)', '+   const [active, setActive] = useState<Shop | null>(null)',
          '+   const shops = useShops({ box })', '+', '+   return (', '+     <MapView initial={BANGKOK} onMove={setBox}>', '+       {shops.map(s => (',
          '+         <Pin key={s.id} at={s.geo}', '+           label={`${s.avgPrice}฿`}', '+           onPress={() => setActive(s)} />', '+       ))}',
          '+       {active && <ShopCard shop={active} />}', '+     </MapView>', '+   )', '+ }',
        ],
      },
      { kind: 'read', target: 'src/ShopCard.tsx' },
      { kind: 'run', target: 'npm run dev' },
    ],
  },
  {
    id: 'api', name: 'product-api', app: 'vscode', title: 'Get GET /products under 200ms with every test passing', startedAgo: 161, context: 83, cost: 6.43, agents: ['Explore', 'code-reviewer'],
    old: [
      { path: 'src/repo/products.ts', added: 386, removed: 300, code: ['- const rows = await repo.all()', '+ const rows = await repo.page(cursor, 50)'] },
      { path: 'src/lib/cache.ts', added: 1, removed: 0, code: ['+ export const cache = new LRU({ max: 500, ttl: 30_000 })'] },
    ],
    script: [
      { kind: 'run', target: 'node bench/products.js' },
      { kind: 'edit', target: 'src/repo/products.sql', code: ['- SELECT p.*, c.name FROM products p', '+ SELECT p.id, p.name, p.price, c.name', '+ FROM products p', '  LEFT JOIN categories c ON c.id = p.category_id'] },
      { kind: 'test', target: 'npm test', ok: true },
      { kind: 'edit', target: 'db/008_index.sql', code: ['+ CREATE INDEX products_category_price', '+   ON products (category_id, price);'] },
    ],
  },
  {
    id: 'game', name: 'detective-game', app: 'terminal', title: 'Let the player collect clues in a notebook', startedAgo: 55, context: 61, cost: 1.4, agents: ['Explore'],
    plan: ['Shape the clue data', 'Add the collect button', 'Build the notebook page', 'Save on the device'], planDone: 2,
    old: [{ path: 'src/store/evidence.ts', added: 512, removed: 64, code: ['+ export type Clue = { id: string; found: number; note: string }'] }],
    script: [
      { kind: 'edit', target: 'src/Notebook.tsx', code: ['+ <ul>', '+   {clues.map(c => <Clue key={c.id} {...c} />)}', '+ </ul>'] },
      { kind: 'edit', target: 'src/store/clues.ts', code: ['+ addClue: (c) => set(s => ({ clues: [...s.clues, c] })),'] },
      { kind: 'test', target: 'npm test clues', ok: true },
    ],
  },
  {
    id: 'infra', name: 'payments-gateway-integration-service', app: 'vscode', startedAgo: 8, context: 12, cost: 0.22,
    title: 'Move the payment settings out of the code and into environment files, keep the old names working for one release, add a check that stops the server when a key is missing, and write down every new variable in the setup guide',
    old: [
      { path: '.env/dev.json', added: 9, removed: 0, code: [], hidden: true },
      { path: 'packages/server/src/configuration/environment/loadPaymentConfiguration.ts', added: 44, removed: 12, code: ['- const key = settings.paymentKey', "+ const key = required('PAYMENT_KEY')"] },
    ],
    script: [
      { kind: 'read', target: 'packages/server/src/configuration/environment/loadPaymentConfiguration.ts' },
      { kind: 'other', target: 'github: create_issue' },
      { kind: 'run', target: 'PAYMENT_KEY=••• npm start' },
    ],
  },
  {
    id: 'portfolio', name: 'portfolio', app: 'desktop', title: 'Add pages for 3 new projects', startedAgo: 58, context: 35, cost: 0.8,
    plan: ['Build the project pages', 'Fix the menu', 'Check it on a phone'], planDone: 3,
    old: [
      { path: 'projects/data.ts', added: 3, removed: 0, code: ["+ { slug: 'dorm', title: 'Dorms', year: 2026 },", "+ { slug: 'food', title: 'Food', year: 2026 },", "+ { slug: 'game', title: 'Detective game', year: 2026 },"] },
      { path: 'src/Nav.tsx', added: 1, removed: 1, code: ['- <a href="/work">Work</a>', '+ <a href="/projects">Projects</a>'] },
    ],
    done: { ago: 20, says: 'Added 3 pages and fixed the menu. All 14 tests pass.' },
  },
  {
    id: 'nightly', name: 'docs-site', app: 'headless', title: 'Fix broken links in the docs', startedAgo: 6, cost: 0.04,
    old: [{ path: 'guide/start.md', added: 1, removed: 1, code: ['- [Install](/instal)', '+ [Install](/install)'] }],
    done: { ago: 3, says: 'Fixed 1 link out of 212 checked' }, closedAgo: 3,
  },
]

/** Two sessions that work on the same thing, so they write to each other in turn. */
const TALK = ['food', 'api'] as const
const TALK_EVERY = 9000

export function fakeState(now: number): State {
  const changes: Change[] = SAMPLES.flatMap(s => opening(s, now)).sort((a, b) => a.at - b.at)
  changes.push({ session: TALK[1], at: now, type: 'message', from: TALK[0] })
  return changes.reduce(reduce, EMPTY)
}

function opening(s: Sample, now: number): Change[] {
  const began = now - s.startedAgo * MINUTE
  const settled = now - (s.waiting?.ago ?? s.done?.ago ?? 0) * MINUTE
  const at = (time: number, ...bodies: ChangeBody[]) => bodies.map((body): Change => ({ session: s.id, at: time, name: s.name, app: s.app, model: 'claude-opus-5-6', address: s.id, ...body }))
  return [
    ...at(began, { type: 'start', ...(s.parentId && { parentId: s.parentId }) }, { type: 'prompt', text: s.title }),
    ...at(began, ...(s.plan ? [planOf(s.plan, s.planDone ?? 0)] : [])),
    ...at(began, ...(s.agents ?? []).map((type, i): ChangeBody => ({ type: 'agentStart', agent: { id: `${s.id}-${i}`, type } }))),
    ...at(settled, ...(s.old ?? []).map((f): ChangeBody => ({ type: 'stepEnd', ok: true, step: { kind: 'edit', target: f.path }, file: oldFile(f, settled) }))),
    ...at(settled, {
      type: 'usage', costUsd: s.cost, ...(s.context && { context: { percent: s.context, tokens: s.context * 2000 } }),
      limits: [
        { kind: 'five_hour', percentUsed: 62, resetsAt: new Date(now + 108 * MINUTE).toISOString() },
        { kind: 'seven_day', percentUsed: 38, resetsAt: new Date(now + 4100 * MINUTE).toISOString() },
      ],
    }),
    ...at(settled, ...(s.waiting ? [{ type: 'ask', ask: { kind: s.waiting.kind, text: s.waiting.text, tool: s.waiting.tool } }, { type: 'waiting' }] as ChangeBody[] : [])),
    ...at(settled, ...(s.done ? [{ type: 'says', text: s.done.says }, { type: 'turnEnd' }] as ChangeBody[] : [])),
    ...at(now - (s.closedAgo ?? 0) * MINUTE, ...(s.closedAgo ? [{ type: 'end' } as ChangeBody] : [])),
  ]
}

const planOf = (texts: string[], done: number): ChangeBody =>
  ({ type: 'plan', items: texts.map((text, i) => ({ text, state: i < done ? 'done' : i === done ? 'doing' : 'todo' })) })

const linesOf = (code: string[]): Line[] => code.map(l => ({ sign: l[0] as Line['sign'], text: l.slice(2) }))

function oldFile(f: OldFile, at: number): FileChange {
  const patch = linesOf(f.code)
  const shown = patch.filter(l => l.sign !== ' ').length
  return { path: f.path, at, added: f.added, removed: f.removed, patch, ...(f.hidden && { hidden: true }), ...(!f.hidden && shown < f.added + f.removed && { cut: true }) }
}

/** Keeps the sample sessions working until the returned function is called. */
export function playFake(send: (change: Change) => void, clock: () => number = Date.now): () => void {
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const later = (ms: number, run: () => void) => {
    const timer = setTimeout(() => { timers.delete(timer); run() }, ms)
    timers.add(timer)
  }
  let asking = false
  const emit = (session: string, ...bodies: ChangeBody[]) => bodies.forEach(b => send({ session, at: clock(), ...b }))

  SAMPLES.filter(s => s.script).forEach((s, i) => {
    let cost = s.cost ?? 0
    const turn = (n: number) => {
      later(STEP_EVERY, () => turn(n + 1))
      if (s.id === 'game' && asking) return
      const act = s.script![n % s.script!.length]!
      const step: Step = { kind: act.kind, target: act.target }
      emit(s.id, { type: 'step', step })
      later(STEP_TAKES, () => {
        if (s.id === 'game' && asking) return
        const patch = act.code && linesOf(act.code)
        const file = patch && { path: act.target, at: clock(), added: patch.filter(l => l.sign === '+').length, removed: patch.filter(l => l.sign === '-').length, patch }
        emit(s.id, { type: 'stepEnd', step, ok: act.ok ?? true, ...(file && { file }) }, { type: 'usage', costUsd: (cost += 0.02) })
        if (act.advance && n < s.script!.length) emit(s.id, { type: 'planAdvance' })
      })
    }
    later(300 + i * 900, () => turn(0))
  })

  const ask = () => {
    asking = true
    emit('game', { type: 'ask', ask: { kind: 'question', text: 'Should a new game clear the clues?', tool: 'AskUserQuestion' } }, { type: 'waiting' })
    later(60_000, () => { asking = false; emit('game', { type: 'working' }) })
  }
  later(20_000, ask)

  const talk = (n: number) => {
    emit(TALK[n % 2]!, { type: 'message', from: TALK[(n + 1) % 2]! })
    later(TALK_EVERY, () => talk(n + 1))
  }
  later(4000, () => talk(0))

  return () => timers.forEach(clearTimeout)
}
