import type { Session } from '@starminal/shared'
import { fakeState } from '@starminal/shared'
import { useState } from 'react'
import { LangProvider } from '../lib/i18n'
import type { Reach } from '../lib/reach'
import { Switch } from '../ui/kit/Switch'
import { SessionCard } from '../ui/SessionCard'
import { useApp } from './store'
import { useNow } from './useNow'

/** Every case a card must handle, side by side, for designing it. Open /#cards */
export function CardGallery() {
  const { lang, setLang } = useApp()
  const now = useNow()
  const [cases] = useState(() => cardCases(Date.now()))
  return (
    <LangProvider value={lang}>
      <main className="mx-auto max-w-330 p-4 wide:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-hero text-3xl font-extrabold italic">SessionCard</h1>
          <Switch label="Language" value={lang} onChange={setLang} options={[{ value: 'th', text: 'TH' }, { value: 'en', text: 'EN' }]} />
        </div>
        <ul className="grid items-start gap-x-5 gap-y-6 wide:grid-cols-[repeat(auto-fill,minmax(360px,1fr))]">
          {cases.map(([name, session, open]) => (
            <li key={name} className="min-w-0">
              <p className="mb-1.5 font-mono text-sm text-mute">{name}</p>
              <Openable session={session} now={now} startOpen={open} />
            </li>
          ))}
        </ul>
      </main>
    </LangProvider>
  )
}

/** Here the button finds nothing, so its message can be seen too. */
const REACH: Reach = { apps: ['terminal', 'vscode', 'desktop', 'unknown'], go: async () => 'blinks' }

function Openable({ session, now, startOpen }: { session: Session; now: number; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen)
  return <SessionCard session={session} reach={REACH} now={now} open={open} onToggle={() => setOpen(!open)} />
}

function cardCases(now: number): [string, Session, boolean][] {
  const { sessions } = fakeState(now)
  const get = (id: string) => sessions.find(s => s.id === id)!
  const fresh: Session = { id: 'fresh', tool: 'claude-code', app: 'terminal', name: 'new-idea', title: '', status: 'done', statusAt: now - 9000, startedAt: now - 9000, lastEventAt: now - 9000, files: [], touched: [], added: 0, removed: 0, agents: [] }
  return [
    ['waiting for permission', get('dorm'), false],
    ['waiting for an answer', { ...get('game'), status: 'waiting', statusAt: now - 30_000, ask: { kind: 'question', text: 'Should a new game clear the clues?' } }, false],
    ['waiting, reason unknown', { ...get('food-map'), status: 'waiting', statusAt: now - 5 * 3_600_000, ask: undefined }, false],
    ['working, with steps', { ...get('food'), now: { kind: 'edit', target: 'src/SearchPage.tsx' } }, false],
    ['working, open', { ...get('food'), id: 'food-open', now: { kind: 'test', target: 'npm test distance' } }, true],
    ['working, no steps, sub-agents, open', { ...get('api'), now: { kind: 'agent', target: 'Review the query plan' } }, true],
    ['thinking', get('food-map'), false],
    ['long prompt, name and path', { ...get('infra'), now: { kind: 'read', target: 'packages/server/src/configuration/environment/loadPaymentConfiguration.ts' } }, true],
    ['done', get('portfolio'), true],
    ['closed', get('nightly'), false],
    ['just opened, nothing known yet', fresh, true],
    ['open before Starminal', { ...fresh, id: 'before', name: 'old-session', app: 'unknown', status: 'working', seenOnly: true }, true],
  ]
}
