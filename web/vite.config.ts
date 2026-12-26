import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The plugin ships the built page, so its paths must work from any address.
  base: './',
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ['test/**/*.test.ts'] },
})
