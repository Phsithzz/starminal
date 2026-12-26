import type { Limit } from '@starminal/shared'
import { duration, limitView } from '../lib/format'
import { useLang, useText } from '../lib/i18n'
import { Meter } from './kit/Meter'

export function LimitMeter({ limit, now }: { limit: Limit; now: number }) {
  const text = useText(), lang = useLang()
  const { percent, resetIn } = limitView(limit, now)
  const name = limit.kind === 'five_hour' || limit.kind === 'seven_day' ? text.limit[limit.kind] : text.limit.other
  return (
    <div className="min-w-35 flex-1 wide:w-40 wide:flex-none min-[1180px]:w-56">
      <div className="flex items-baseline justify-between text-[14px]">
        {name}<b className="font-hero text-xl leading-tight font-bold italic">{percent === null ? '–' : `${percent}%`}</b>
      </div>
      <div className="mx-1.5 my-0.75"><Meter percent={percent ?? 0} label={name} /></div>
      <small className="text-sm text-mute">{percent === null ? text.limit.reset : resetIn !== null && text.limit.resetIn(duration(resetIn, lang))}</small>
    </div>
  )
}
