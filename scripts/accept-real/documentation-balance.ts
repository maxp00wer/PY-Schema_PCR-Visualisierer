/**
 * Dokumentationsbilanz for `npm run accept:real` (PROJ-6): what a generated Dokumentation contains, read back from
 * the file text, against the Aufrufhülle of the Stand counted here on its own (not with the Baustein's `closureOf`),
 * plus Laufzeit, Byte-Gleichheit and external references of the HTML file. Pure functions over the Stand and text.
 */
import {
  createDocumentation,
  type DocumentationFormat,
  type EmbeddedFont,
  type StartObject,
} from '@/features/documentation'
import { de } from '@/i18n/de'
import type { ObjectKind, Stand } from '@/model'
import { forEachCase } from '@/parser'

/** Counts of one Dokumentation, named as in `fixtures/private/dokumentation/erwartet.json`. */
export interface DocumentCounts {
  /** Schema sections. */
  readonly schemen: number
  /** Rows of all Schema tables. */
  readonly schemazeilen: number
  /** PCR sections. */
  readonly pcrs: number
  /** Fälle in all PCR-Fallbäume (groups ESG/Lohnart not counted). */
  readonly faelle: number
  /** Sections marked „nur über deaktivierte Aufrufe“. */
  readonly nurDeaktiviert: number
  /** Entries of „Hinweise zum Stand“, per group. */
  readonly nichtEnthalten: number
  readonly fehlend: number
  readonly diagnosen: number
}

export const COUNT_KEYS = [
  'schemen',
  'schemazeilen',
  'pcrs',
  'faelle',
  'nurDeaktiviert',
  'nichtEnthalten',
  'fehlend',
  'diagnosen',
] as const satisfies readonly (keyof DocumentCounts)[]

const t = de.documentation.doc

/** Group title in „Hinweise zum Stand“ → key of its number of entries. */
const NOTE_GROUPS: Readonly<Record<string, 'nichtEnthalten' | 'fehlend' | 'diagnosen'>> = {
  [t.notContained]: 'nichtEnthalten',
  [t.missingObjects]: 'fehlend',
  [t.diagnoses]: 'diagnosen',
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] }
const zero = (): Mutable<DocumentCounts> => ({
  schemen: 0,
  schemazeilen: 0,
  pcrs: 0,
  faelle: 0,
  nurDeaktiviert: 0,
  nichtEnthalten: 0,
  fehlend: 0,
  diagnosen: 0,
})

/** Kind of a section by its Sprungmarke (`schema-…`, `pcr-…`, `hinweise`). */
const sectionKind = (anchor: string): ObjectKind | 'notes' | undefined =>
  anchor.startsWith('schema-') ? 'schema' : anchor.startsWith('pcr-') ? 'pcr' : anchor === 'hinweise' ? 'notes' : undefined

const occurrences = (text: string, part: string) => text.split(part).length - 1

/** Counts what a Dokumentation (`content` of the given format) contains, read from the text only. */
export function documentCounts(content: string, format: DocumentationFormat): DocumentCounts {
  return format === 'html' ? htmlCounts(content) : markdownCounts(content)
}

/** Lines of a Fallbaum group: `ESG 1`, `Lohnart /101 (alle übrigen)`; everything else in a tree is a Fall. */
const MD_GROUP = new RegExp(`^ *- (${de.pcrView.esg('')}|${t.wageType('')})\\S+( \\(.+\\))?$`)

function markdownCounts(content: string): DocumentCounts {
  const counts = zero()
  let kind: ReturnType<typeof sectionKind>
  let inBody = false
  let afterCalledFrom = false
  let group: (typeof NOTE_GROUPS)[string] | undefined
  for (const line of content.split('\n')) {
    const anchor = /^<a id="([^"]+)"><\/a>$/.exec(line)
    if (anchor) {
      kind = sectionKind(anchor[1])
      inBody = afterCalledFrom = false
      group = undefined
      if (kind === 'schema') counts.schemen++
      if (kind === 'pcr') counts.pcrs++
      continue
    }
    if (kind === 'schema' || kind === 'pcr') {
      if (line.startsWith(`- ${t.kind}: `) && line.includes(t.onlyViaDeactivated)) counts.nurDeaktiviert++
      if (line.startsWith(`- ${t.calledFrom}:`)) afterCalledFrom = true
      else if (afterCalledFrom && line === '') inBody = true
    }
    if (kind === 'schema' && inBody && line.startsWith('| ')) {
      // Each table has a head and a separator row, the rest are Schemazeilen.
      if (/^\| ---( \| ---)* \|$/.test(line)) counts.schemazeilen -= 1
      else counts.schemazeilen++
    }
    if (kind === 'pcr' && inBody && /^ *- /.test(line) && !MD_GROUP.test(line)) counts.faelle++
    if (kind === 'notes') {
      const heading = /^### (.+)$/.exec(line)
      if (heading) group = NOTE_GROUPS[heading[1]]
      else if (group && line.startsWith('- ')) counts[group]++
    }
  }
  return counts
}

function htmlCounts(content: string): DocumentCounts {
  const counts = zero()
  const parts = content.split(/<section id="([^"]+)">/)
  for (let i = 1; i < parts.length; i += 2) {
    const kind = sectionKind(parts[i])
    const body = parts[i + 1].slice(0, parts[i + 1].indexOf('</section>'))
    if (kind === 'schema' || kind === 'pcr') {
      const art = new RegExp(`<span class="label">${t.kind}:</span> ([^<]*)</li>`).exec(body)
      if (art?.[1].includes(t.onlyViaDeactivated)) counts.nurDeaktiviert++
    }
    if (kind === 'schema') {
      counts.schemen++
      const rows = body.slice(body.indexOf('<tbody>'))
      counts.schemazeilen += occurrences(rows, '<tr>') + occurrences(rows, '<tr ')
    }
    if (kind === 'pcr') {
      counts.pcrs++
      const tree = body.indexOf('<ul class="tree">')
      if (tree >= 0) {
        const items = body.slice(tree)
        counts.faelle += occurrences(items, '<li>') - occurrences(items, '<li><span class="group">')
      }
    }
    if (kind === 'notes') {
      for (const match of body.matchAll(/<h3>([^<]*)<\/h3>\n<ul class="notes">(.*?)<\/ul>/g)) {
        const group = NOTE_GROUPS[match[1]]
        if (group) counts[group] += occurrences(match[2], '<li>')
      }
    }
  }
  return counts
}

/** Counts of the Aufrufhülle as `accept:real` expects them in the Dokumentation; `nurDeaktiviert` is not counted here. */
export type ClosureCounts = Omit<DocumentCounts, 'nurDeaktiviert'>

/**
 * The Aufrufhülle of `start`, counted independently of the Baustein „Dokumentation“: a plain search over
 * `stand.calls` that follows every call (Schemazeile → Schema/PCR, PCR → PCR, deaktivierte included) to defined
 * objects only. „Nicht enthalten“ only for a Hauptschema as Startobjekt; fehlend and Diagnosen are the whole Stand.
 */
export function closureCounts(stand: Stand, start: { kind: ObjectKind; name: string }): ClosureCounts {
  const key = (kind: ObjectKind, name: string) => `${kind}:${name}`
  const next = new Map<string, { kind: ObjectKind; name: string }[]>()
  for (const call of stand.calls) {
    const from = call.from.kind === 'schema-line' ? key('schema', call.from.schema) : key('pcr', call.from.pcr)
    const list = next.get(from) ?? []
    list.push(call.to)
    next.set(from, list)
  }
  const defined = (kind: ObjectKind, name: string) => (kind === 'schema' ? stand.schemas : stand.pcrs).has(name)
  const seen = new Set<string>()
  const queue = defined(start.kind, start.name) ? [start] : []
  for (const object of queue) {
    const k = key(object.kind, object.name)
    if (seen.has(k)) continue
    seen.add(k)
    for (const to of next.get(k) ?? []) if (defined(to.kind, to.name) && !seen.has(key(to.kind, to.name))) queue.push(to)
  }
  const schemas = [...stand.schemas.values()].filter((s) => seen.has(key('schema', s.name)))
  const pcrs = [...stand.pcrs.values()].filter((p) => seen.has(key('pcr', p.name)))
  let faelle = 0
  for (const pcr of pcrs) forEachCase(pcr, () => faelle++)
  const main = start.kind === 'schema' && stand.mainSchemas.includes(start.name)
  return {
    schemen: schemas.length,
    schemazeilen: schemas.reduce((n, s) => n + s.lines.length, 0),
    pcrs: pcrs.length,
    faelle,
    nichtEnthalten: main ? stand.schemas.size + stand.pcrs.size - schemas.length - pcrs.length : 0,
    fehlend: stand.missing.length,
    diagnosen: stand.diagnoses.length,
  }
}

/** One format of a Dokumentation in the Bilanz. */
export interface FormatBalance {
  readonly format: DocumentationFormat
  /** Generation time of the first of the two runs. */
  readonly ms: number
  /** Generated twice with the same input: same text. */
  readonly identical: boolean
  /** Size of the file in bytes (UTF-8). */
  readonly bytes: number
  readonly counts: DocumentCounts
  /** References out of the file (HTML only; empty for Markdown). */
  readonly external: readonly string[]
}

export interface DocumentationBalance {
  readonly start: StartObject
  readonly closure: ClosureCounts
  /** Markdown, then HTML. */
  readonly formats: readonly [FormatBalance, FormatBalance]
}

/** Above this, generating one Dokumentation is too slow (spec: D000 in under 1 s). */
export const MAX_MS = 1_000

/**
 * Generates the Dokumentation of `start` in both formats (each twice, as the app does: no „ohne PCRs“) and reads it
 * back; `fonts` are embedded into the HTML file as in the app.
 */
export function documentationBalance(
  stand: Stand,
  start: StartObject,
  fonts?: readonly EmbeddedFont[],
): DocumentationBalance {
  const one = (format: DocumentationFormat): FormatBalance => {
    const begin = performance.now()
    const first = createDocumentation(stand, { start, format, fonts }).content
    const ms = Math.round(performance.now() - begin)
    const second = createDocumentation(stand, { start, format, fonts }).content
    return {
      format,
      ms,
      identical: first === second,
      bytes: new TextEncoder().encode(first).length,
      counts: documentCounts(first, format),
      external: format === 'html' ? externalReferences(first) : [],
    }
  }
  return { start, closure: closureCounts(stand, start), formats: [one('markdown'), one('html')] }
}

const FORMAT_NAMES: Readonly<Record<DocumentationFormat, string>> = { markdown: 'Markdown', html: 'HTML' }

/**
 * Every problem of a Dokumentationsbilanz as one German line naming export, Startobjekt and format: a count of the
 * Dokument other than the Aufrufhülle, generation over 1 s, two runs not byte-identical, Markdown and HTML counting
 * differently, an external reference. Empty if all is well.
 */
export function checkDocumentationBalance(balance: DocumentationBalance, exportName: string): string[] {
  const where = `${exportName}, Startobjekt ${balance.start.name}`
  const failures: string[] = []
  const [markdown, html] = balance.formats
  const format = (f: FormatBalance) => {
    const at = `${where}, ${FORMAT_NAMES[f.format]}`
    for (const key of Object.keys(balance.closure) as (keyof ClosureCounts)[])
      if (f.counts[key] !== balance.closure[key])
        failures.push(`${at}: ${key} Dokument ${f.counts[key]}, Aufrufhülle ${balance.closure[key]}`)
    if (f.ms > MAX_MS) failures.push(`${at}: Erzeugung ${f.ms} ms (über 1 s)`)
    if (!f.identical) failures.push(`${at}: zweimal erzeugt, nicht byte-gleich`)
  }
  format(markdown)
  for (const key of COUNT_KEYS)
    if (markdown.counts[key] !== html.counts[key])
      failures.push(`${where}: ${key} Markdown ${markdown.counts[key]}, HTML ${html.counts[key]}`)
  format(html)
  for (const reference of html.external) failures.push(`${where}, HTML: externer Verweis ${reference}`)
  return failures
}

/** Attributes whose value the browser loads or navigates to; only Sprungmarken (`#…`) stay inside the file. */
const REFERENCE_ATTRIBUTES = new Set([
  'href',
  'src',
  'srcset',
  'action',
  'formaction',
  'poster',
  'data',
  'background',
  'cite',
  'longdesc',
  'manifest',
  'ping',
  'xlink:href',
  'codebase',
  'archive',
  'usemap',
  'lowsrc',
  'dynsrc',
  'icon',
])
/** Elements that load or run something by themselves. */
const FORBIDDEN_ELEMENTS = new Set(['script', 'iframe', 'frame', 'object', 'embed', 'applet', 'base'])

/** `url(…)` other than embedded `data:`, and every `@import`, in a piece of CSS. */
function cssReferences(css: string): string[] {
  const found: { at: number; text: string }[] = []
  for (const match of css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi))
    if (!match[2].trim().toLowerCase().startsWith('data:')) found.push({ at: match.index, text: match[0] })
  for (const match of css.matchAll(/@import\s+[^;]*/gi)) found.push({ at: match.index, text: match[0].trim() })
  return found.sort((a, b) => a.at - b.at).map((f) => f.text)
}

/**
 * References out of an HTML file, in file order: reference attributes not pointing to a Sprungmarke, `url()` other
 * than `data:` and `@import` in `<style>` and `style` attributes, and elements such as `<script>`. Only tags and CSS
 * are read, never the text: an address in a comment of the export is no reference.
 */
export function externalReferences(html: string): string[] {
  const found: string[] = []
  const tags = /<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/g
  for (const tag of html.matchAll(tags)) {
    const element = tag[1].toLowerCase()
    if (FORBIDDEN_ELEMENTS.has(element)) found.push(`<${element}>`)
    for (const attribute of tag[2].matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const name = attribute[1].toLowerCase()
      const value = attribute[2] ?? attribute[3] ?? attribute[4] ?? ''
      if (REFERENCE_ATTRIBUTES.has(name) && !value.startsWith('#')) found.push(`${name}="${value}"`)
      if (name === 'style') found.push(...cssReferences(value))
    }
    if (element === 'style') {
      const from = tag.index + tag[0].length
      found.push(...cssReferences(html.slice(from, html.indexOf('</style>', from))))
    }
  }
  return found
}
