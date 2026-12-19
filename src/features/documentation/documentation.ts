import { de } from '@/i18n/de'
import type { Stand } from '@/model'
import { closureOf, type ClosureOptions, type ObjectRef } from './closure'
import { renderHtml, type EmbeddedFont } from './html'
import { renderMarkdown } from './markdown'
import { buildStructure, countsOf, type DocumentationCounts } from './structure'

/**
 * Baustein „Dokumentation“ (PROJ-6, ADR 0006): a pure function from the Stand to a file, no React, no DOM. It reads
 * only the Stand (ADR 0001) and has no Erzeugungszeitpunkt and no random IDs, so the same input gives the same bytes.
 */

/** The Schema or PCR the Dokumentation starts with; it must be defined in the Stand. */
export type StartObject = ObjectRef

/** Choices of the dialog besides the format („ohne PCRs“). */
export type DocumentationOptions = ClosureOptions

export type DocumentationFormat = 'html' | 'markdown'

export type { EmbeddedFont }

export interface DocumentationRequest {
  readonly start: StartObject
  readonly format: DocumentationFormat
  /** Fonts of the app to embed into an HTML file; without them it falls back to the reader's system fonts. */
  readonly fonts?: readonly EmbeddedFont[]
  /** „ohne PCRs“: only the schemas; PCR calls are named „nicht enthalten“. Ignored with a PCR as Startobjekt. */
  readonly withoutPcrs?: boolean
  /** The Stand is the Beispiel (PROJ-11): the Kopf says „Beispieldaten“. Without it the file has no Vermerk. */
  readonly example?: boolean
}

export interface Documentation {
  readonly content: string
  readonly fileName: string
  readonly counts: DocumentationCounts
}

export type { DocumentationCounts }

const EXTENSIONS: Readonly<Record<DocumentationFormat, string>> = { html: 'html', markdown: 'md' }

export function createDocumentation(stand: Stand, request: DocumentationRequest): Documentation {
  const structure = buildStructure(stand, request.start, { withoutPcrs: request.withoutPcrs, example: request.example })
  return {
    content: request.format === 'html' ? renderHtml(structure, request.fonts) : renderMarkdown(structure),
    fileName: fileNameOf(request.start.name, EXTENSIONS[request.format]),
    counts: structure.counts,
  }
}

/** The Anzahlen shown in the dialog: the same Aufrufhülle as the file, without building the file. */
export function documentationCounts(stand: Stand, start: StartObject, options: DocumentationOptions = {}): DocumentationCounts {
  return countsOf(stand, start, closureOf(stand, start, options))
}

/** `<Startobjekt>-dokumentation.<ext>`; characters not allowed in file names (Windows rules) become `_`. */
function fileNameOf(name: string, extension: string): string {
  const safe = [...name].map((char) => (char < ' ' || '\\/:*?"<>|'.includes(char) ? '_' : char)).join('')
  return de.documentation.fileName(safe, extension)
}
