import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

/** Vite writes this file with the licenses of the libraries it finds in the scripts. */
export const LICENSES = 'library-licenses.txt'

/** Libraries that Vite has no text for: one comes without its license file, and the other makes styles instead of scripts. */
const TEXTS = {
  '@react-three/fiber': resolve(import.meta.dirname, 'react-three-fiber.txt'),
  tailwindcss: resolve(import.meta.dirname, '../../node_modules/tailwindcss/LICENSE'),
}

/** Every license asks to come along with the code, so a library without a text stops the build. */
export function withTexts(list: string, texts: Record<string, string>): string {
  const [head, ...parts] = list.split(/^(?=## )/m), named = new Set<string>()
  const full = parts.map(part => {
    const [title = '', ...text] = part.trim().split('\n'), name = title.replace(/^## /, '').split(' - ')[0]!
    named.add(name)
    if (text.length) return part
    if (!texts[name]) throw new Error(`${name} comes without the text of its license. Add it in web/licenses.`)
    return `${title}\n\n${texts[name].trim()}\n\n`
  })
  const rest = Object.entries(texts).filter(([name]) => !named.has(name)).map(([name, text]) => `## ${name}\n\n${text.trim()}\n`)
  return [head, ...full, '\n', rest.join('\n')].join('')
}

export function licenses(): Plugin {
  return {
    name: 'starminal:licenses',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const file = bundle[LICENSES]
        if (file?.type !== 'asset') throw new Error('Vite did not collect the licenses of the libraries.')
        file.source = withTexts(String(file.source), Object.fromEntries(Object.entries(TEXTS).map(([name, path]) => [name, readFileSync(path, 'utf8')])))
      },
    },
  }
}
