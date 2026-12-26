import type { Limit } from '@starminal/shared'
import { useText, type Lang } from '../lib/i18n'
import type { Link } from '../lib/link'
import { DiscordLink } from './DiscordLink'
import { Switch } from './kit/Switch'
import { LimitMeter } from './LimitMeter'

type Props = { limits: Limit[]; now: number; link: Link; lang: Lang; onLang(lang: Lang): void }

export function Header({ limits, now, link, lang, onLang }: Props) {
  const text = useText()
  return (
    <header className="banner relative z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b-3 border-black px-4 pt-2.5 pb-3 wide:gap-x-6 wide:px-6 min-[1180px]:gap-x-9">
      <div>
        <h1 className="font-hero text-[39px] leading-none font-extrabold italic text-shadow-comic">STARMINAL</h1>
        <p className="mt-1 text-sm" role="status">{link === 'live' ? text.tagline : text.link[link]}</p>
      </div>
      <div className="order-3 flex w-full flex-wrap gap-x-7 gap-y-2 wide:order-none wide:ml-auto wide:w-auto wide:gap-x-5 min-[1180px]:gap-x-7">
        {limits.map(l => <LimitMeter key={l.kind} limit={l} now={now} />)}
      </div>
      <div className="ml-auto flex items-center gap-2 wide:ml-0 wide:gap-3">
        <DiscordLink />
        <Switch label={text.label.lang} value={lang} onChange={onLang} options={[{ value: 'th', text: 'TH' }, { value: 'en', text: 'EN' }]} />
      </div>
    </header>
  )
}
