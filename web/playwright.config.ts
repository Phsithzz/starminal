import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:5181'

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  // Every page draws 3D, on a machine without a graphics card too. More at once would only slow each other down.
  workers: 3,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: url,
    // The installed Chrome, so nothing has to be downloaded.
    channel: 'chrome',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'npx vite build && npx vite preview --host 127.0.0.1 --port 5181 --strictPort', url, reuseExistingServer: false },
})
