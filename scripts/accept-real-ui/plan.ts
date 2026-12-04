/**
 * Plan of `npm run accept:real:ui`: which views are taken of an export and under which file
 * name. Reads only the Stand from the import (ADR 0001), the browser then drives the UI there.
 */
import type { Stand } from '@/model'

export type ViewId =
  | 'start'
  | 'hauptschema-aufgeklappt'
  | 'schema-details'
  | 'pcr-details'
  | 'pcr-aufrufbaum'
  | 'diagnosen'

export type ViewPlan =
  | { readonly view: 'start' }
  | { readonly view: 'hauptschema-aufgeklappt' | 'schema-details'; readonly schema: string }
  | { readonly view: 'pcr-details' | 'pcr-aufrufbaum'; readonly pcr: string }
  | { readonly view: 'diagnosen' }
  | { readonly view: ViewId; readonly skipped: string }

export type Theme = 'light' | 'dark'
export const THEMES: readonly Theme[] = ['light', 'dark']
export const WIDTHS = [1440, 375] as const

/** First entry with the highest score (ties: order of the Stand), or none if all score 0. */
function most<T>(items: Iterable<T>, score: (item: T) => number): T | undefined {
  let best: T | undefined
  let bestScore = 0
  for (const item of items) {
    const s = score(item)
    if (s > bestScore) [best, bestScore] = [item, s]
  }
  return best
}

/**
 * The six views of an export, in the order they are taken: Start nach dem Import, erstes
 * Hauptschema eine Ebene aufgeklappt, Detailspalte des Schemas mit den meisten Zeilen,
 * Detailspalte der PCR mit den meisten Zeilen, PCR-Aufrufbaum der PCR mit den meisten
 * PCR-Aufrufen, Diagnosen. A view the export has nothing for is skipped with a reason.
 */
export function planViews(stand: Stand): ViewPlan[] {
  const main = stand.mainSchemas.at(0)
  const schema = most(stand.schemas.values(), (s) => s.lines.length)?.name
  const pcr = most(stand.pcrs.values(), (p) => p.lines.length)?.name
  const pcrCalls = new Map<string, number>()
  for (const c of stand.calls)
    if (c.from.kind === 'pcr-line' && c.to.kind === 'pcr') pcrCalls.set(c.from.pcr, (pcrCalls.get(c.from.pcr) ?? 0) + 1)
  const caller = most(stand.pcrs.keys(), (name) => pcrCalls.get(name) ?? 0)

  return [
    { view: 'start' },
    main ? { view: 'hauptschema-aufgeklappt', schema: main } : { view: 'hauptschema-aufgeklappt', skipped: 'kein Hauptschema' },
    schema ? { view: 'schema-details', schema } : { view: 'schema-details', skipped: 'kein Schema im Export' },
    pcr ? { view: 'pcr-details', pcr } : { view: 'pcr-details', skipped: 'keine PCR im Export' },
    caller ? { view: 'pcr-aufrufbaum', pcr: caller } : { view: 'pcr-aufrufbaum', skipped: 'keine PCR ruft eine PCR auf' },
    stand.diagnoses.length > 0 ? { view: 'diagnosen' } : { view: 'diagnosen', skipped: 'keine Diagnosen' },
  ]
}

const THEME_NAMES: Record<Theme, string> = { light: 'hell', dark: 'dunkel' }

/** File name of a screenshot: export (without extension), view, theme, width. */
export function screenshotFile(exportName: string, view: ViewId, theme: Theme, width: number): string {
  const base = exportName
    .replace(/\.[^.]*$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${base}__${view}__${THEME_NAMES[theme]}__${width}px.png`
}
