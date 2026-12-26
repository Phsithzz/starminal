import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/500.css'
import '@fontsource/ibm-plex-sans-thai/600.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/kanit/600.css'
import '@fontsource/kanit/700-italic.css'
import '@fontsource/kanit/800-italic.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { App } from './App'
import { CardGallery } from './CardGallery'

addEventListener('hashchange', () => location.reload())

createRoot(document.getElementById('root')!).render(
  <StrictMode>{location.hash === '#cards' ? <CardGallery /> : <App />}</StrictMode>,
)
