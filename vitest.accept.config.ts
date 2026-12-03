import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Nur für `npm run accept:real`: Abnahme mit echten Exporten aus fixtures/private (siehe scripts/accept-real.test.ts).
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['scripts/accept-real.test.ts'], environment: 'node', testTimeout: 300_000, silent: false },
})
