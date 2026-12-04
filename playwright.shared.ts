import type { PlaywrightTestConfig } from '@playwright/test'

/** Dev server start shared by the E2E suite and `accept:real:ui`, each on its own port. */
export const devServer = (port: number): NonNullable<PlaywrightTestConfig['webServer']> => ({
  command: `npx vite --port ${port} --strictPort`,
  url: `http://localhost:${port}`,
  reuseExistingServer: !process.env.CI,
})
