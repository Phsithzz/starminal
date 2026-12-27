import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { demo } from './demo'
import { LICENSES, licenses } from './licenses'

export default defineConfig({
  plugins: [react(), tailwindcss(), licenses(), demo()],
  // The plugin ships the built page, so its paths must work from any address.
  base: './',
  build: { chunkSizeWarningLimit: 1500, license: { fileName: LICENSES } },
  test: { include: ['test/**/*.test.ts'] },
})
