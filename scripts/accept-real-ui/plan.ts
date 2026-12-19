/**
 * Plan of `npm run accept:real:ui`: which views are taken of an export and under which file
 * name. Reads only the Stand from the import (ADR 0001), the browser then drives the UI there.
 */
import { closureOf } from '@/features/documentation/closure'
import type { ObjectKind, Stand } from '@/model'
import { isPcrToPcr } from '../accept-real/calls'
import { countBy } from '../accept-real/count'
import type { Theme } from './ui'

export type ViewId =
  | 'start'
  | 'main-schema-expanded'
  | 'schema-details'
  | 'pcr-details'
  | 'pcr-call-tree'
  | 'diagnoses'
  | 'pcr-esg-branches'
  | 'wage-type-hits'
  | 'operation-pcrs'
  | 'called-from'
  | 'documentation-dialog'
  | 'documentation-html'
  | 'documentation-html-schema'
  | 'documentation-html-pcr'
  | 'search-hits'

/** How a view is called in the console output and in screenshot file names (German, like the UI). */
export const VIEW_LABELS: Record<ViewId, string> = {
  start: 'start',
  'main-schema-expanded': 'hauptschema-aufgeklappt',
  'schema-details': 'schema-details',
  'pcr-details': 'pcr-details',
  'pcr-call-tree': 'pcr-aufrufbaum',
  diagnoses: 'diagnosen',
  'pcr-esg-branches': 'pcr-esg-zweige',
  'wage-type-hits': 'lohnart-fundstellen',
  'operation-pcrs': 'operation-pcrs',
  'called-from': 'aufgerufen-aus',
  'documentation-dialog': 'dokumentation-dialog',
  'documentation-html': 'dokumentation-html',
  'documentation-html-schema': 'dokumentation-html-schema-meiste-zeilen',
  'documentation-html-pcr': 'dokumentation-html-pcr-meiste-zeilen',
  'search-hits': 'suchtreffer',
}

export type ViewPlan =
  | { readonly view: 'start' }
  | { readonly view: 'main-schema-expanded' | 'schema-details'; readonly schema: string }
  | { readonly view: 'pcr-details' | 'pcr-call-tree' | 'pcr-esg-branches'; readonly pcr: string }
  | { readonly view: 'diagnoses' }
  | { readonly view: 'wage-type-hits'; readonly wageType: string }
  | { readonly view: 'operation-pcrs'; readonly operation: string }
  /** Schema or PCR whose „Aufgerufen aus“ is shown; `missing`: a Fehlendes Objekt. */
  | { readonly view: 'called-from'; readonly kind: ObjectKind; readonly name: string; readonly missing: boolean }
  /** Dokumentation (PROJ-6) with the Hauptschema as Startobjekt: the dialog, and the downloaded HTML file opened. */
  | { readonly view: 'documentation-dialog' | 'documentation-html'; readonly schema: string }
  /**
   * The opened HTML file of the Dokumentation of the Hauptschema `schema`, scrolled to the section of `object` (of Art
   * `kind`): the schema („documentation-html-schema“) or PCR („documentation-html-pcr“) of that Dokumentation with the
   * most lines.
   */
  | {
      readonly view: 'documentation-html-schema' | 'documentation-html-pcr'
      readonly schema: string
      readonly kind: ObjectKind
      readonly object: string
    }
  | { readonly view: 'search-hits'; readonly text: string }
  | { readonly view: ViewId; readonly skipped: string }

/** Why the views of the Hauptschema are skipped. */
const NO_MAIN_SCHEMA = 'kein Hauptschema'

export const THEMES: readonly Theme[] = ['light', 'dark']
export const WIDTHS = [1440, 375] as const

/**
 * Score of an entry: numbers compared in order, the next one only decides on a tie of the ones
 * before. All scores of one ranking have the same length; all zeros means „does not count“.
 */
type Score = readonly number[]

/** First entry with the highest score (ties: order of the Stand), or none if all score only zeros. */
function firstWithHighestScore<T>(items: Iterable<T>, score: (item: T) => Score): T | undefined {
  let best: T | undefined
  let bestScore: Score = []
  for (const item of items) {
    const s = score(item)
    if (isHigher(s, bestScore)) [best, bestScore] = [item, s]
  }
  return best
}

/** Whether `a` ranks above `b`; a missing position counts as 0. */
function isHigher(a: Score, b: Score): boolean {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const [x, y] = [a[i] ?? 0, b[i] ?? 0]
    if (x !== y) return x > y
  }
  return false
}

/**
 * The views of an export, in the order they are taken: Start nach dem Import, erstes
 * Hauptschema eine Ebene aufgeklappt, Detailspalte des Schemas mit den meisten Zeilen,
 * Detailspalte der PCR mit den meisten Zeilen, PCR-Aufrufbaum der PCR mit den meisten
 * PCR-Aufrufen, Diagnosen, Detailspalte der PCR mit den meisten ESG-Zweigen (only PCRs with at
 * least two count; ties: most lines, then order of the Stand; may be the same PCR as
 * „pcr-details“), Lohnarten-Detail der Lohnart mit den meisten Fundstellen (Querverweis-Index; ties:
 * order of the index), Operations-Detail der Operation in den meisten PCRs (Querverweis-Index; ties:
 * most lines, then order of the index), „Aufgerufen aus“ of the schema, PCR or Fehlendes Objekt
 * with the most direct call sites (Querverweis-Index; ties: order of the index, a schema and a PCR
 * of the same name by their first call site), Dialog „Dokumentation erstellen“ and the downloaded HTML file of the
 * first Hauptschema as Startobjekt, the HTML file scrolled to the schema and to the PCR with the most lines among
 * the objects of that Dokumentation (ties: order in the document, i.e. schemas in order of their first call, PCRs by
 * name), offene Trefferliste der Suche nach dem Namen der
 * Operation (last, the open search would cover the views after it). A view the export has nothing
 * for is skipped with a reason.
 */
export function planViews(stand: Stand): ViewPlan[] {
  const main = stand.mainSchemas.at(0)
  const schema = firstWithHighestScore(stand.schemas.values(), (s) => [s.lines.length])?.name
  const pcr = firstWithHighestScore(stand.pcrs.values(), (p) => [p.lines.length])?.name
  const pcrCalls = countBy(stand.calls.filter(isPcrToPcr), (c) => c.from.pcr)
  const caller = firstWithHighestScore(stand.pcrs.keys(), (name) => [pcrCalls.get(name) ?? 0])
  const branched = firstWithHighestScore(stand.pcrs.values(), (p) =>
    p.branches.length >= 2 ? [p.branches.length, p.lines.length] : [0, 0],
  )?.name
  const wageType = firstWithHighestScore(stand.index.wageTypes, ([, hits]) => [hits.length])?.[0]
  const operation = firstWithHighestScore(stand.index.operations, ([, hits]) => [
    new Set(hits.map((hit) => hit.pcr)).size,
    hits.length,
  ])?.[0]
  const called = firstWithHighestScore(calledObjects(stand), (o) => [o.calls])

  return [
    { view: 'start' },
    main ? { view: 'main-schema-expanded', schema: main } : { view: 'main-schema-expanded', skipped: NO_MAIN_SCHEMA },
    schema ? { view: 'schema-details', schema } : { view: 'schema-details', skipped: 'kein Schema im Export' },
    pcr ? { view: 'pcr-details', pcr } : { view: 'pcr-details', skipped: 'keine PCR im Export' },
    caller ? { view: 'pcr-call-tree', pcr: caller } : { view: 'pcr-call-tree', skipped: 'keine PCR ruft eine PCR auf' },
    stand.diagnoses.length > 0 ? { view: 'diagnoses' } : { view: 'diagnoses', skipped: 'keine Diagnosen' },
    branched
      ? { view: 'pcr-esg-branches', pcr: branched }
      : { view: 'pcr-esg-branches', skipped: 'keine PCR mit mehreren ESG-Zweigen' },
    wageType
      ? { view: 'wage-type-hits', wageType }
      : { view: 'wage-type-hits', skipped: 'keine Lohnart im Export' },
    operation
      ? { view: 'operation-pcrs', operation }
      : { view: 'operation-pcrs', skipped: 'keine Operation im Export' },
    called
      ? { view: 'called-from', kind: called.kind, name: called.name, missing: called.missing }
      : { view: 'called-from', skipped: 'kein Aufruf im Export' },
    main ? { view: 'documentation-dialog', schema: main } : { view: 'documentation-dialog', skipped: NO_MAIN_SCHEMA },
    main ? { view: 'documentation-html', schema: main } : { view: 'documentation-html', skipped: NO_MAIN_SCHEMA },
    ...documentationSections(stand, main),
    operation ? { view: 'search-hits', text: operation } : { view: 'search-hits', skipped: 'keine Operation zum Suchen' },
  ]
}

/**
 * The HTML file of the Dokumentation of the Hauptschema `main` (with PCRs, the preset of the dialog), scrolled to the
 * schema and to the PCR with the most lines among its objects (ties: order in the document).
 */
function documentationSections(stand: Stand, main: string | undefined): ViewPlan[] {
  if (!main)
    return [
      { view: 'documentation-html-schema', skipped: NO_MAIN_SCHEMA },
      { view: 'documentation-html-pcr', skipped: NO_MAIN_SCHEMA },
    ]
  const { schemas, pcrs } = closureOf(stand, { kind: 'schema', name: main })
  // The Hauptschema itself comes first in the document: it is shown if no schema has more lines.
  const schema = firstWithHighestScore(schemas, (name) => [stand.schemas.get(name)!.lines.length]) ?? main
  const pcr = firstWithHighestScore(pcrs, (name) => [stand.pcrs.get(name)!.lines.length])
  return [
    { view: 'documentation-html-schema', schema: main, kind: 'schema', object: schema },
    pcr
      ? { view: 'documentation-html-pcr', schema: main, kind: 'pcr', object: pcr }
      : { view: 'documentation-html-pcr', skipped: 'keine PCR in der Dokumentation des Hauptschemas' },
  ]
}

/**
 * Every called schema and PCR with its number of direct call sites, in the order of the index.
 * The index is keyed by name only: a schema and a PCR of the same name come in the order of
 * their first call site.
 */
function* calledObjects(stand: Stand) {
  for (const [name, hits] of stand.index.calls)
    for (const kind of new Set(hits.map((hit) => hit.to.kind))) {
      const calls = hits.filter((hit) => hit.to.kind === kind)
      yield { kind, name, missing: calls[0].missing, calls: calls.length }
    }
}

export const THEME_NAMES: Record<Theme, string> = { light: 'hell', dark: 'dunkel' }

/** The export's name without extension, safe for the file system: the start of every file name of the run. */
const fileBase = (exportName: string) =>
  exportName
    .replace(/\.[^.]*$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** File name of a screenshot: export (without extension), view, theme, width. */
export function screenshotFile(exportName: string, view: ViewId, theme: Theme, width: number): string {
  return `${fileBase(exportName)}__${VIEW_LABELS[view]}__${THEME_NAMES[theme]}__${width}px.png`
}

/**
 * File name of the downloaded HTML file of the Dokumentation, next to the screenshots: one per export, so each
 * download of the run (and the next run) overwrites it instead of adding files.
 */
export function documentationHtmlFile(exportName: string): string {
  return `${fileBase(exportName)}__dokumentation.html`
}

/** The views of the opened HTML file of the Dokumentation: its start, and scrolled to a section. */
const DOCUMENTATION_HTML_VIEWS: readonly ViewId[] = ['documentation-html', 'documentation-html-schema', 'documentation-html-pcr']

/** Whether the view shows the opened HTML file of the Dokumentation (a page of its own, light only). */
export const isDocumentationHtml = (view: ViewId) => DOCUMENTATION_HTML_VIEWS.includes(view)

/**
 * True if the screenshot shows the viewport as a person sees it, false if it shows the part of
 * the page the view is about, completely. Wide: always the viewport. Narrow (columns stacked):
 * the part, except „Start nach dem Import“ (it is about the whole page), „Suchtreffer“, whose field lies
 * over the header and whose hit list floats below the header's box (no element's box holds both), the
 * Dokumentationsdialog (it lies over the page) and the HTML file (as long as hundreds of pages: its start, or the
 * window scrolled to the section of the schema or PCR with the most lines, which alone may be thousands of lines).
 */
export function screenshotsViewport(view: ViewId, width: number): boolean {
  return (
    width >= 768 ||
    view === 'start' ||
    view === 'search-hits' ||
    view === 'documentation-dialog' ||
    isDocumentationHtml(view)
  )
}

/** The HTML file of the Dokumentation is light only (printable): one picture per width, no dark one. */
export function themesOf(view: ViewId): readonly Theme[] {
  return isDocumentationHtml(view) ? ['light'] : THEMES
}
