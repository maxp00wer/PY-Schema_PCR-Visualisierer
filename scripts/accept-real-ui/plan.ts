/**
 * Plan of `npm run accept:real:ui`: which views are taken of an export and under which file
 * name. Reads only the Stand from the import (ADR 0001), the browser then drives the UI there.
 */
import type { Stand } from '@/model'
import { isPcrToPcr } from '../accept-real/calls'
import { countBy } from '../accept-real/count'
import type { Theme } from './ui'

export type ViewId = 'start' | 'main-schema-expanded' | 'schema-details' | 'pcr-details' | 'pcr-call-tree' | 'diagnoses'

/** How a view is called in the console output and in screenshot file names (German, like the UI). */
export const VIEW_LABELS: Record<ViewId, string> = {
  start: 'start',
  'main-schema-expanded': 'hauptschema-aufgeklappt',
  'schema-details': 'schema-details',
  'pcr-details': 'pcr-details',
  'pcr-call-tree': 'pcr-aufrufbaum',
  diagnoses: 'diagnosen',
}

export type ViewPlan =
  | { readonly view: 'start' }
  | { readonly view: 'main-schema-expanded' | 'schema-details'; readonly schema: string }
  | { readonly view: 'pcr-details' | 'pcr-call-tree'; readonly pcr: string }
  | { readonly view: 'diagnoses' }
  | { readonly view: ViewId; readonly skipped: string }

export const THEMES: readonly Theme[] = ['light', 'dark']
export const WIDTHS = [1440, 375] as const

/** First entry with the highest score (ties: order of the Stand), or none if all score 0. */
function firstWithHighestScore<T>(items: Iterable<T>, score: (item: T) => number): T | undefined {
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
  const schema = firstWithHighestScore(stand.schemas.values(), (s) => s.lines.length)?.name
  const pcr = firstWithHighestScore(stand.pcrs.values(), (p) => p.lines.length)?.name
  const pcrCalls = countBy(stand.calls.filter(isPcrToPcr), (c) => c.from.pcr)
  const caller = firstWithHighestScore(stand.pcrs.keys(), (name) => pcrCalls.get(name) ?? 0)

  return [
    { view: 'start' },
    main ? { view: 'main-schema-expanded', schema: main } : { view: 'main-schema-expanded', skipped: 'kein Hauptschema' },
    schema ? { view: 'schema-details', schema } : { view: 'schema-details', skipped: 'kein Schema im Export' },
    pcr ? { view: 'pcr-details', pcr } : { view: 'pcr-details', skipped: 'keine PCR im Export' },
    caller ? { view: 'pcr-call-tree', pcr: caller } : { view: 'pcr-call-tree', skipped: 'keine PCR ruft eine PCR auf' },
    stand.diagnoses.length > 0 ? { view: 'diagnoses' } : { view: 'diagnoses', skipped: 'keine Diagnosen' },
  ]
}

const THEME_NAMES: Record<Theme, string> = { light: 'hell', dark: 'dunkel' }

/** File name of a screenshot: export (without extension), view, theme, width. */
export function screenshotFile(exportName: string, view: ViewId, theme: Theme, width: number): string {
  const base = exportName
    .replace(/\.[^.]*$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${base}__${VIEW_LABELS[view]}__${THEME_NAMES[theme]}__${width}px.png`
}
