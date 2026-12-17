import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './browser-tests',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4174/m/', ...devices['Pixel 7'], locale: 'zh-CN', launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined } },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174/m/',
    cwd: import.meta.dirname,
    reuseExistingServer: !process.env.CI,
    timeout: 30000
  }
})
