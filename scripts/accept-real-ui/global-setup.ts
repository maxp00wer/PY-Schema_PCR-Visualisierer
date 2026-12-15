import { mkdirSync, rmSync } from 'node:fs'
import { privateExports, privatePairs, SCREENSHOT_DIR } from '../paths.ts'

/** Before the run: an empty output folder, so only this run's screenshots are in it. */
export default function globalSetup() {
  if (privateExports().length === 0 && privatePairs().length === 0) return
  rmSync(SCREENSHOT_DIR, { recursive: true, force: true })
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
}
