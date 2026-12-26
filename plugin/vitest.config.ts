import { defineConfig } from 'vitest/config'

// The tests run the built files, because those are what people get.
export default defineConfig({ test: { globalSetup: './test/build.ts', testTimeout: 30_000 } })
