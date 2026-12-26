import { expect, test } from 'vitest'
import { withTexts } from '../licenses'

const list = '# Licenses\n\nThe app bundles these:\n\n## a - 1.0.0 (MIT)\n\nMIT License\n\nCopyright (c) A\n\n## @b/c - 2.0.0 (MIT)\n\n## d - 1.0.0 (MIT)\n\nCopyright (c) D\n'

test('a library that comes without its license text gets the text kept here, and Vite leaves out the styles', () => {
  const all = withTexts(list, { '@b/c': 'Copyright (c) B\n', tailwindcss: 'Copyright (c) T\n' })
  expect(all).toContain('## @b/c - 2.0.0 (MIT)\n\nCopyright (c) B\n\n## d')
  expect(all).toContain('## a - 1.0.0 (MIT)\n\nMIT License\n\nCopyright (c) A\n\n## @b/c')
  expect(all.trimEnd()).toMatch(/## tailwindcss\n\nCopyright \(c\) T$/)
})

test('a new library without a text stops the build', () => {
  expect(() => withTexts(list, {})).toThrow('@b/c')
})
