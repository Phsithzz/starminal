import { createContext, useContext } from 'react'
import en from './texts/en.json'
import th from './texts/th.json'

export type Lang = 'th' | 'en'

type Value = string | number
/** `{count}` in a text is the place of the value with that name. */
const fill = (text: string, values: Record<string, Value>) => text.replace(/\{(\w+)\}/g, (hole, name) => String(values[name] ?? hole))

/** The words come from Tolgee and are part of the page, so it never asks the internet for them. Texts with a place in them become functions. */
const textsOf = (t: typeof en) => ({
  ...t,
  limit: { ...t.limit, resetIn: (time: string) => fill(t.limit.resetIn, { time }) },
  asks: {
    question: (text: string) => fill(t.asks.question, { text }),
    permission: (text: string) => fill(t.asks.permission, { text }),
    other: (_: string) => t.asks.other,
  },
  waited: (time: string) => fill(t.waited, { time }),
  ago: (time: string) => fill(t.ago, { time }),
  steps: (done: Value, all: Value) => fill(t.steps, { done, all }),
  context: (percent: Value) => fill(t.context, { percent }),
  waitsIn: (app: string) => fill(t.waitsIn, { app }),
  file: {
    ...t.file,
    showAll: (count: Value) => fill(t.file.showAll, { count }),
    nth: (number: Value, count: Value) => fill(t.file.nth, { number, count }),
    missing: (count: Value) => fill(t.file.missing, { count }),
  },
  alert: (name: string) => fill(t.alert, { name }),
  tab: (count: Value) => fill(t.tab, { count }),
  duration: {
    days: (days: Value, hours: Value) => fill(t.duration.days, { days, hours }),
    hours: (hours: Value, minutes: Value) => fill(t.duration.hours, { hours, minutes }),
    minutes: (minutes: Value) => fill(t.duration.minutes, { minutes }),
    seconds: (seconds: Value) => fill(t.duration.seconds, { seconds }),
  },
})

export const TEXT = { th: textsOf(th), en: textsOf(en) }

const LangContext = createContext<Lang>('en')
export const LangProvider = LangContext.Provider
export const useLang = () => useContext(LangContext)
export const useText = () => TEXT[useLang()]
