import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dirname, '..', '..')
/** Echte Exporte, gitignored, nie committen. */
export const PRIVATE_DIR = join(ROOT, 'fixtures', 'private')
/** Output of `accept:real:ui`, gitignored: the screenshots show customer schemas. */
export const SCREENSHOT_DIR = join(ROOT, 'accept-screenshots')

/** The exports in `fixtures/private/`, sorted by name. */
export function privateExports(): { name: string; path: string }[] {
  if (!existsSync(PRIVATE_DIR)) return []
  return readdirSync(PRIVATE_DIR)
    .filter((f) => f.endsWith('.txt'))
    .sort()
    .map((name) => ({ name, path: join(PRIVATE_DIR, name) }))
}
