import { defineConfig, devices } from '@playwright/test'
import { devServer } from './playwright.shared.ts'
import { privateExports, privatePairs } from './scripts/paths.ts'

// Nur für `npm run accept:real:ui`: Screenshots fester Ansichten echter Exporte aus fixtures/private
// (siehe scripts/accept-real-ui/accept-real-ui.spec.ts). Eigener Port, damit er neben `npm run e2e` läuft.
const PORT = Number(process.env.ACCEPT_UI_PORT ?? 4183)
// `accept:pr` sets ACCEPT_UI_FRESH_SERVER=1: never reuse a server already on the port, it might run foreign code.
const freshServer = process.env.ACCEPT_UI_FRESH_SERVER === '1'
const hasExports = privateExports().length > 0 || privatePairs().length > 0

export default defineConfig({
  testDir: './scripts/accept-real-ui',
  testMatch: 'accept-real-ui.spec.ts',
  // One export after the other: the screenshots are the result, not the speed.
  workers: 1,
  timeout: 600_000,
  reporter: 'list',
  globalSetup: './scripts/accept-real-ui/global-setup.ts',
  globalTeardown: './scripts/accept-real-ui/global-teardown.ts',
  outputDir: './test-results/accept-real-ui',
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Without exports and pairs nothing runs, so no dev server is started either.
  webServer: hasExports ? { ...devServer(PORT), ...(freshServer && { reuseExistingServer: false }) } : undefined,
})
