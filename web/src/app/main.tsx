import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../fonts.css'
import '../index.css'
import { App } from './App'
import { CardGallery } from './CardGallery'

addEventListener('hashchange', () => location.reload())

createRoot(document.getElementById('root')!).render(
  <StrictMode>{location.hash === '#cards' ? <CardGallery /> : <App />}</StrictMode>,
)
