import { useEffect, useState } from 'react'
import { LangProvider, TEXT } from '../lib/i18n'
import { countFor } from '../lib/sessions'
import { FilePanel } from '../ui/FilePanel'
import { FilterBar } from '../ui/FilterBar'
import { Header } from '../ui/Header'
import { SessionList } from '../ui/SessionList'
import { StageControls } from '../ui/StageControls'
import { Toast } from '../ui/Toast'
import { openSource } from './openSource'
import { Scene } from './Scene'
import { useApp } from './store'
import { useNow } from './useNow'

export function App() {
  const app = useApp()
  const now = useNow()
  const [sceneFailed, setSceneFailed] = useState(false)
  const text = TEXT[app.lang]
  const { sessions, limits } = app.data
  const selected = sessions.find(s => s.id === app.selected)
  const alert = sessions.find(s => s.id === app.alert)
  const waiting = countFor('waiting', sessions)

  useEffect(() => openSource(useApp.getState()), [])
  useEffect(() => useApp.getState().prune(now), [now])
  useEffect(() => { document.title = (waiting ? `${text.tab(waiting)} ` : '') + 'Starminal' }, [waiting, text])
  useEffect(() => { document.documentElement.lang = app.lang }, [app.lang])
  useEffect(() => {
    // A page over the whole screen closes first, and the level behind it stays.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) useApp.getState().up() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  return (
    <LangProvider value={app.lang}>
      <div className="flex min-h-full flex-col wide:h-full">
        <Header limits={limits} now={now} link={app.link} lang={app.lang} onLang={app.setLang} />
        <main className="flex min-h-0 flex-1 flex-col wide:grid wide:grid-cols-[minmax(340px,404px)_minmax(0,1fr)]">
          <section aria-label={text.label.scene} className="relative h-[72vh] min-h-115 overflow-hidden bg-ink wide:order-last wide:h-auto wide:min-h-0">
            <Scene onFail={() => setSceneFailed(true)} />
            <StageControls session={selected} file={app.file} layout={app.layout} sceneFailed={sceneFailed}
              onAll={() => app.pick(null)} onSession={() => app.openFile(null)} onUp={app.up} onLayout={app.setLayout} />
            {selected && <FilePanel key={selected.id} session={selected} file={app.file} open={app.code} onFile={app.openFile} onOpen={app.showCode} />}
          </section>
          <aside aria-label={text.label.sessions} className="thin-scroll border-black bg-page wide:overflow-y-auto wide:border-r-3">
            <FilterBar sessions={sessions} value={app.filter} onChange={app.setFilter} />
            <SessionList sessions={sessions} link={app.link} reach={app.reach} now={now} filter={app.filter} selected={app.selected} onPick={app.pick} />
          </aside>
        </main>
        {alert && <Toast session={alert} onOpen={() => app.pick(alert.id)} onClose={app.dismiss} />}
      </div>
    </LangProvider>
  )
}
