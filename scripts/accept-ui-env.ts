// Shared by `playwright.accept.config.ts` (reads) and `accept:pr` (sets, scripts/accept-pr/ui-run.ts).

/** The usual port of `accept:real:ui`, its own so it runs next to `npm run e2e`. */
export const DEFAULT_UI_PORT = 4183

/** Environment variable with the port of `accept:real:ui`; default {@link DEFAULT_UI_PORT}. */
export const UI_PORT_ENV = 'ACCEPT_UI_PORT'

/**
 * Environment variable: `1` turns off `reuseExistingServer`, so Playwright starts its own dev server and fails instead
 * of checking a server that already listens on the port (it might run foreign code).
 */
export const FRESH_SERVER_ENV = 'ACCEPT_UI_FRESH_SERVER'
