import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
/**
 * Echte Exporte, gitignored, nie committen. Ein Git-Worktree hat keinen eigenen Ordner: Dann gilt
 * `fixtures/private/` des Haupt-Checkouts, so dass kein Symlink nötig ist.
 */
export const PRIVATE_DIR = privateDir()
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

/** `fixtures/private/` of this checkout, else that of the main checkout (from inside a Git worktree). */
function privateDir(): string {
  const own = join(ROOT, 'fixtures', 'private')
  if (existsSync(own)) return own
  try {
    const commonDir = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
      cwd: ROOT,
      encoding: 'utf8',
    }).trim()
    const main = join(dirname(commonDir), 'fixtures', 'private')
    return existsSync(main) ? main : own
  } catch {
    return own
  }
}
