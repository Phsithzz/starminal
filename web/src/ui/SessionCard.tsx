import type { Session } from '@starminal/shared'
import type { CSSProperties } from 'react'
import { duration, gist, shortTarget } from '../lib/format'
import { useLang, useText } from '../lib/i18n'
import { lookOf } from '../lib/look'
import { canGo, type Reach } from '../lib/reach'
import { nameOf } from '../lib/sessions'
import { Fact } from './kit/Fact'
import { Meter } from './kit/Meter'
import { Segments } from './kit/Segments'
import { GoTo } from './GoTo'
import { StatusIcon } from './StatusIcon'

type Props = { session: Session; reach?: Reach | null; now: number; open: boolean; onToggle(): void }

/** One session as a comic panel. See every case at /#cards. */
export function SessionCard({ session: s, reach = null, now, open, onToggle }: Props) {
  const text = useText()
  const look = lookOf(s.id)
  const planDone = s.plan?.filter(p => p.state === 'done').length ?? 0

  return (
    <article
      style={{ '--world': look.card, '--glow': look.glow } as CSSProperties}
      className={`world-card relative overflow-hidden border-3 ${open ? 'world-card-open' : ''} ${s.status === 'waiting' ? 'border-wait' : s.status === 'closed' ? 'border-paper/40' : 'border-paper'}`}
    >
      <span aria-hidden className="world-planet absolute top-8.5 -right-8.5 size-29.5 rounded-full" />

      <button type="button" aria-expanded={open} onClick={onToggle} className="relative block w-full px-3.5 pb-3">
        <span className="mb-2 -ml-3.5 block w-fit max-w-[calc(100%-6.5rem)] border-r-2 border-b-2 border-black bg-cap py-1 pr-3 pl-3.5 text-[14px] leading-snug text-cap-ink">
          <span className="line-clamp-2 wrap-anywhere">{s.title || (s.seenOnly ? text.seenOnly.title : text.noPrompt)}</span>
        </span>
        <span className="absolute top-2 right-2.5 flex items-center gap-1.5 text-sm whitespace-nowrap">
          <StatusIcon status={s.status} /><Clock session={s} now={now} />
        </span>
        <span className="block pr-20 font-hero text-2xl leading-tight font-extrabold wrap-anywhere italic text-shadow-comic">
          {nameOf(s)}
          {s.app !== 'unknown' && <small className="ml-2 font-sans text-sm font-normal whitespace-nowrap not-italic text-shadow-none text-soft">{text.app[s.app]}</small>}
        </span>
        <span className="mt-1 line-clamp-2 pr-20 wrap-anywhere"><Doing session={s} /></span>
        {s.plan && s.plan.length > 0 && (
          <span className="mt-2 flex items-center gap-2.5 pr-20 text-sm text-soft">
            <Segments states={s.plan.map(p => p.state)} />{text.steps(planDone, s.plan.length)}
          </span>
        )}
      </button>

      {reach && canGo(s, reach) && (open || s.status === 'waiting') && <GoTo session={s} go={reach.go} />}
      {open && <Details session={s} />}
    </article>
  )
}

function Clock({ session: s, now }: { session: Session; now: number }) {
  const text = useText(), lang = useLang()
  const since = duration(now - s.statusAt, lang)
  if (s.status === 'waiting') return text.waited(since)
  if (s.status === 'working') return since
  return text.ago(since)
}

/** The one line that answers "what is it doing?" */
export function Doing({ session: s }: { session: Session }) {
  const text = useText()
  if (s.status === 'waiting') return s.ask?.text ? text.asks[s.ask.kind](s.ask.text) : text.asks.other('')
  if (s.seenOnly) return text.seenOnly.body
  if (s.status === 'working') return s.now ? <>{text.verb[s.now.kind]} <code className="font-mono text-[13.5px] font-medium">{shortTarget(s.now.target)}</code></> : text.thinking
  return s.says ? gist(s.says) : (s.title ? text.status[s.status] : text.ready)
}

function Details({ session: s }: { session: Session }) {
  const text = useText()
  const hasFacts = s.touched.length > 0 || s.costUsd !== undefined || s.agents.length > 0
  if (!s.plan && !hasFacts && !s.context) return null
  const mark = { done: '✓', doing: '→', todo: '○' }
  return (
    <div className="relative mx-2.5 mb-2.5 space-y-2.5 bg-ink/84 px-3.5 py-3">
      {s.plan && (
        <ol className="text-[14.5px]">
          {s.plan.map((p, i) => (
            <li key={p.id ?? i} className={`flex gap-2 py-0.5 ${p.state === 'doing' ? 'font-semibold text-paper' : 'text-mute'}`}>
              <span className="w-3.5 flex-none">{mark[p.state]}</span>{p.text}
            </li>
          ))}
        </ol>
      )}
      <dl className="flex flex-wrap justify-between gap-x-3 gap-y-1">
        {s.touched.length > 0 && <Fact name={text.facts.files}>{s.touched.length}</Fact>}
        {s.touched.length > 0 && <Fact name={text.facts.lines}>+{s.added} −{s.removed}</Fact>}
        {s.costUsd !== undefined && <Fact name={text.facts.cost}>${s.costUsd.toFixed(2)}</Fact>}
        {s.agents.length > 0 && <Fact name={text.facts.agents}>{s.agents.length}</Fact>}
      </dl>
      {s.context && (
        <div className="space-y-1.5 px-0.5 text-sm text-mute">
          <Meter percent={s.context.percent} label={text.context(s.context.percent)} />{text.context(s.context.percent)}
        </div>
      )}
    </div>
  )
}
