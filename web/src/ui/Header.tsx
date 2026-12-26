import type { Limit } from '@starminal/shared'
import { useText, type Lang } from '../lib/i18n'
import type { Link } from '../lib/link'
import { Switch } from './kit/Switch'
import { LimitMeter } from './LimitMeter'

type Props = { limits: Limit[]; now: number; link: Link; lang: Lang; onLang(lang: Lang): void }

export function Header({ limits, now, link, lang, onLang }: Props) {
  const text = useText()
  return (
    <header className="banner relative z-20 flex flex-wrap items-center gap-x-9 gap-y-2 border-b-3 border-black px-4 pt-2.5 pb-3 wide:px-6">
      <div>
        <h1 className="font-hero text-[39px] leading-none font-extrabold italic text-shadow-comic">STARMINAL</h1>
        <p className="mt-1 text-sm" role="status">{link === 'live' ? text.tagline : text.link[link]}</p>
      </div>
      <div className="order-3 flex w-full flex-wrap gap-x-7 gap-y-2 wide:order-none wide:ml-auto wide:w-auto">
        {limits.map(l => <LimitMeter key={l.kind} limit={l} now={now} />)}
      </div>
      <div className="ml-auto wide:ml-0">
        <Switch label={text.label.lang} value={lang} onChange={onLang} options={[{ value: 'th', text: 'TH' }, { value: 'en', text: 'EN' }]} />
      </div>
    </header>
  )
}
