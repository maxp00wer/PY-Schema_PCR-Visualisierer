import type { PlaywrightTestConfig } from '@playwright/test'

/**
 * Dev server start shared by the E2E suite and `accept:real:ui`, each on its own port. Fixed to
 * 127.0.0.1: Without `--host`, Vite may listen on `[::1]` only while Playwright probes `localhost`
 * via IPv4, and the start times out.
 */
export const devServer = (port: number): NonNullable<PlaywrightTestConfig['webServer']> => ({
  command: `npx vite --port ${port} --strictPort --host 127.0.0.1`,
  url: `http://127.0.0.1:${port}`,
  reuseExistingServer: !process.env.CI,
})
