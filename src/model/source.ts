import type { SourceRef } from './types'

/** True if both Fundstellen point to the same line of the same file. */
export function sameSource(a: SourceRef, b: SourceRef): boolean {
  return a.fileName === b.fileName && a.line === b.line
}

/** Stable key of a Fundstelle (e.g. a React key of a row). */
export const sourceKey = (source: SourceRef): string => `${source.fileName}:${source.line}`
