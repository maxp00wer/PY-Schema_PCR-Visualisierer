import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { privateExports, privatePairs, SCREENSHOT_DIR } from '../paths.ts'

/** After the run: the paths of all screenshots, to open and check them before the merge. */
export default function globalTeardown() {
  if (privateExports().length === 0 && privatePairs().length === 0) {
    console.log('\naccept:real:ui übersprungen: keine Exporte und keine Vergleichspaare in fixtures/private/.')
    return
  }
  const files = existsSync(SCREENSHOT_DIR) ? readdirSync(SCREENSHOT_DIR).filter((f) => f.endsWith('.png')).sort() : []
  console.log(`\n${files.length} Screenshots:`)
  for (const f of files) console.log(join(SCREENSHOT_DIR, f))
}
