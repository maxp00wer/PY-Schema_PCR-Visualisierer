import { readFileSync } from 'node:fs'
import type { ExportFile } from '@/parser'

const FIXTURE_DIR = new URL('../../fixtures/rpdasc00/', import.meta.url)

/** Loads a fixture from fixtures/rpdasc00/ as an ExportFile (name + raw bytes). */
export function fixture(name: string): ExportFile {
  return { name, bytes: new Uint8Array(readFileSync(new URL(name, FIXTURE_DIR))) }
}
