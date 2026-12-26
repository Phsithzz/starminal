import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:5181'

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  // Every page draws 3D, and GitHub's machines have no graphics card. More at once would only slow each other down.
  workers: process.env.CI ? 1 : 3,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: url,
    // The installed Chrome, so nothing has to be downloaded.
    channel: 'chrome',
    // Names in the scene stand still, so they can be clicked on a slow machine too.
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'npx vite build && npx vite preview --host 127.0.0.1 --port 5181 --strictPort', url, reuseExistingServer: false },
})
