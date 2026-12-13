/**
 * Plan of `npm run accept:real:ui` for a Vergleichspaar (PROJ-5): which views are taken and under which file name.
 * Reads only the two Stände (ADR 0001); the browser then drives the UI there.
 */
import type { Stand } from '@/model'
import { changeList, compareStands, type ChangeEntry } from '@/features/compare/compare'
import { THEME_NAMES } from './plan'
import type { Theme } from './ui'

export type CompareViewId = 'change-list' | 'diagram-marks' | 'schema-comparison' | 'pcr-comparison'

/** How a view is called in the console output and in screenshot file names (German, like the UI). */
export const COMPARE_VIEW_LABELS: Record<CompareViewId, string> = {
  'change-list': 'aenderungsliste',
  'diagram-marks': 'diagramm-markierungen',
  'schema-comparison': 'gegenueberstellung-schema',
  'pcr-comparison': 'gegenueberstellung-pcr',
}

export type CompareViewPlan =
  | { readonly view: 'change-list' | 'diagram-marks' }
  | { readonly view: 'schema-comparison' | 'pcr-comparison'; readonly name: string }
  | { readonly view: CompareViewId; readonly skipped: string }

/** The geänderte object with the most geänderten, neuen and entfernten Zeilen bzw. Fälle (ties: first by name). */
function mostChanged(entries: readonly ChangeEntry[]): string | undefined {
  const size = (e: ChangeEntry) => (e.counts ? e.counts.changed + e.counts.added + e.counts.removed : 0)
  let best: ChangeEntry | undefined
  for (const e of entries) if (e.change === 'changed' && (!best || size(e) > size(best))) best = e
  return best?.name
}

/**
 * The views of a pair: Änderungsliste, Diagramm mit Markierungen (first Hauptschema of the Vergleichsstand) and the
 * Gegenüberstellung of the geänderten Schemas resp. PCR with the most changes. Without such an object the view is
 * skipped.
 */
export function planCompareViews(base: Stand, compare: Stand): CompareViewPlan[] {
  const list = changeList(compareStands(base, compare))
  const schema = mostChanged(list.schemas)
  const pcr = mostChanged(list.pcrs)
  return [
    { view: 'change-list' },
    compare.mainSchemas.length > 0 ? { view: 'diagram-marks' } : { view: 'diagram-marks', skipped: 'kein Hauptschema' },
    schema ? { view: 'schema-comparison', name: schema } : { view: 'schema-comparison', skipped: 'kein geändertes Schema' },
    pcr ? { view: 'pcr-comparison', name: pcr } : { view: 'pcr-comparison', skipped: 'keine geänderte PCR' },
  ]
}

/** File name of a screenshot of a pair: `vergleich-<pair>`, view, theme, width. */
export function compareScreenshotFile(pair: string, view: CompareViewId, theme: Theme, width: number): string {
  const base = `vergleich-${pair}`.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
  return `${base}__${COMPARE_VIEW_LABELS[view]}__${THEME_NAMES[theme]}__${width}px.png`
}
