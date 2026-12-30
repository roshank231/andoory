import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.E2E_ANDROID_PORT ?? 5188)

export default defineConfig({
  testDir: './e2e/android',
  use: {
    ...devices['Pixel 7'],
    defaultBrowserType: 'chromium',
    baseURL: `http://localhost:${port}`,
    launchOptions: { executablePath: process.env.PW_CHROMIUM },
  },
  webServer: {
    command: `node node_modules/vite/bin/vite.js --mode android --host localhost --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    env: { VITE_E2E: 'true' },
  },
})
