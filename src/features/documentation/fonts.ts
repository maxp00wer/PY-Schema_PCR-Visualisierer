import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?inline'
import inter600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?inline'
import mono400 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?inline'
import type { EmbeddedFont } from './html'

/**
 * The app's fonts (from `@fontsource`, latin subset incl. umlauts) as `data:` URLs for the HTML-Ausgabe. Vite inlines
 * them at build time, nothing is fetched at runtime. Loaded lazily, so they are not in the app's main bundle.
 */
export const DOCUMENT_FONTS: readonly EmbeddedFont[] = [
  { family: 'Inter', weight: 400, dataUrl: inter400 },
  { family: 'Inter', weight: 600, dataUrl: inter600 },
  { family: 'JetBrains Mono', weight: 400, dataUrl: mono400 },
]
