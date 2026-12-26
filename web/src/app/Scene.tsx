import { Component, lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import { useApp } from './store'

const Multiverse = lazy(() => import('../theme/multiverse'))

/** The 3D side. When it cannot run, the page goes on without it and says so. */
export function Scene({ onFail }: { onFail(): void }) {
  const [works] = useState(hasWebGL)
  const { data, selected, file, layout, filter, lang, pick, openFile, up } = useApp()
  useEffect(() => { if (!works) onFail() }, [works, onFail])
  if (!works) return null
  return (
    <Guard onFail={onFail}>
      <Suspense fallback={null}>
        <Multiverse sessions={data.sessions} selected={selected} file={file} layout={layout} filter={filter} lang={lang} onPick={pick} onFile={openFile} onUp={up} />
      </Suspense>
    </Guard>
  )
}

function hasWebGL(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return context !== null
  } catch {
    return false
  }
}

class Guard extends Component<{ onFail(): void; children: ReactNode }, { broken: boolean }> {
  override state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  override componentDidCatch() { this.props.onFail() }
  override render() { return this.state.broken ? null : this.props.children }
}
