import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build works on GitHub Pages under any repo path.
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // scripts/accept-real.test.ts is not here: it runs only via `npm run accept:real`.
    include: ['src/**/*.test.{ts,tsx}', 'scripts/accept-real/**/*.test.ts', 'scripts/accept-real-ui/**/*.test.ts', 'scripts/accept-pr/**/*.test.ts'],
    environment: 'node',
  },
})
