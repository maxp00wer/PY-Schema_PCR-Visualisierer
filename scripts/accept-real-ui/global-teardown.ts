import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { privateExports, privatePairs, SCREENSHOT_DIR } from '../paths.ts'

/** After the run: the paths of all screenshots and HTML files of the Dokumentation, to open and check them before the merge. */
export default function globalTeardown() {
  if (privateExports().length === 0 && privatePairs().length === 0) {
    console.log('\naccept:real:ui übersprungen: keine Exporte und keine Vergleichspaare in fixtures/private/.')
    return
  }
  const files = existsSync(SCREENSHOT_DIR) ? readdirSync(SCREENSHOT_DIR).sort() : []
  const pngs = files.filter((f) => f.endsWith('.png'))
  const htmls = files.filter((f) => f.endsWith('.html'))
  console.log(`\n${pngs.length} Screenshots:`)
  for (const f of pngs) console.log(join(SCREENSHOT_DIR, f))
  if (htmls.length > 0) {
    console.log(`\n${htmls.length} HTML-Dateien der Dokumentation (enthalten Kundenlogik, nur lokal):`)
    for (const f of htmls) console.log(join(SCREENSHOT_DIR, f))
  }
}
