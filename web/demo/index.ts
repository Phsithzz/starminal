import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

export const DEMO = 'https://starminal.vercel.app/'
/** `npm run pictures` takes it again. */
export const PREVIEW = resolve(import.meta.dirname, '../../docs/preview.jpg')

const TITLE = 'Starminal: every AI coding session, live on one page'
const ABOUT = 'See what each of your Claude Code sessions is doing, which one needs you, and how much of your plan is left. Try it with sample data.'

/** What a post or a chat shows for a link to the demo. */
export function tags() {
  const meta = (key: 'name' | 'property', name: string, content: string) => ({ tag: 'meta', attrs: { [key]: name, content } as Record<string, string>, injectTo: 'head' as const })
  return [
    meta('name', 'description', ABOUT),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'Starminal'),
    meta('property', 'og:url', DEMO),
    meta('property', 'og:title', TITLE),
    meta('property', 'og:description', ABOUT),
    meta('property', 'og:image', `${DEMO}preview.jpg`),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', 'The name Starminal over a dark space where every AI session is a glass bubble. Two are orange because they need an answer.'),
    meta('name', 'twitter:card', 'summary_large_image'),
  ]
}

/** The page on your own computer is never shared, so it goes without these. */
export function demo(): Plugin {
  return {
    name: 'starminal:demo',
    apply: (_, { mode }) => mode === 'demo',
    transformIndexHtml: tags,
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'preview.jpg', source: readFileSync(PREVIEW) }) },
  }
}
