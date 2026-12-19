import { arrangePcr, OTHERWISE, orderedSubCases, type ArrangedBranch } from '@/features/pcr-view/arrange'
import { caseLabelOf, isEmptyCase, operandOf, operationNameOf } from '@/features/pcr-view/case-display'
import { callSites } from '@/features/xref/xref'
import { de } from '@/i18n/de'
import { onlyViaDeactivated } from '@/parser'
import {
  sameSource,
  sourceKey,
  type Bracket,
  type Call,
  type Operation,
  type Pcr,
  type PcrCase,
  type Schema,
  type Stand,
} from '@/model'
import { byName, callsByCaller, closureOf, objectKey, type Closure, type ClosureOptions, type ObjectRef } from './closure'

/**
 * Formatneutrale Struktur of a Dokumentation: Kopf, Inhaltsverzeichnis, one section per object, Hinweise. The
 * renderers (Markdown, HTML) only lay it out, so both formats always say the same. All texts are final (from
 * `de`); content from the export is plain text the renderer must mask.
 */

/** Plain text, or a Sprungmarke to the section of a contained object. */
export type Inline = string | DocLink

export interface DocLink {
  readonly kind: 'link'
  readonly text: string
  /** Target anchor (`anchorOf`), always the anchor of a section in the same document. */
  readonly anchor: string
}

/** A labelled value in a Kopf (document or section). */
export interface Fact {
  readonly label: string
  /** One or more values (e.g. one per export); each value is a run of inlines. */
  readonly values: readonly (readonly Inline[])[]
}

export interface TocEntry {
  readonly anchor: string
  readonly text: string
}

/** Schemazeile in the Schema-Tabelle, with its Klammertiefe. */
export interface SchemaRow {
  /** Zeilennummer as printed. */
  readonly lineNo: string
  /** Klammertiefe: 0 at schema level; lines inside a `BLOCK`, `IF`/`ELSE`/`ENDIF` or loop are one deeper per Klammer. */
  readonly depth: number
  readonly function: string
  /** Par1–Par4; a called object's name is a Sprungmarke if it has a section. */
  readonly params: readonly [Inline, Inline, Inline, Inline]
  readonly text: string
  /** Deactivated line; the renderers mark the row and name „deaktiviert“ first in the Hinweis column. */
  readonly deactivated: boolean
  /** Further Kennzeichen of the line („Klammer nicht geschlossen“). */
  readonly notes: readonly string[]
}

/** Text of the Hinweis column: „deaktiviert“ first, then the further Kennzeichen (the same in both formats). */
export const rowNotes = (row: SchemaRow): string[] => [
  ...(row.deactivated ? [de.documentation.doc.deactivated] : []),
  ...row.notes,
]

/**
 * Fall-Baum of a PCR, fully expanded, with the ordering and hiding rules of the PCR-Ansicht: `hints` replace hidden
 * levels („gilt für alle ESG“, „für alle Lohnarten“), the nodes are ESG-Zweige, Lohnarten and Fälle.
 */
export interface CaseTree {
  readonly kind: 'case-tree'
  readonly hints: readonly string[]
  readonly nodes: readonly CaseTreeNode[]
}

/** ESG-Zweig or Lohnart with a hint („für alle Lohnarten“, „alle übrigen“), or a Fall. */
export type CaseTreeNode = CaseTreeGroup | CaseTreeCase

export interface CaseTreeGroup {
  readonly kind: 'group'
  readonly label: string
  readonly note?: string
  readonly children: readonly CaseTreeNode[]
}

export interface CaseTreeCase {
  readonly kind: 'case'
  /** Ergebnis (`= 1`, `* sonst`, the full variable key of a Fall ohne Elternfall); `''` for the wage-type case. */
  readonly label: string
  /** Operationsfolge; a called PCR is a Sprungmarke if it has a section. */
  readonly operations: readonly (readonly Inline[])[]
  readonly comments: readonly string[]
  /** No operation, comment or Unterfall („keine Operation“). */
  readonly empty: boolean
  readonly children: readonly CaseTreeNode[]
}

export type DocBlock = { readonly kind: 'schema-table'; readonly rows: readonly SchemaRow[] } | CaseTree

export interface DocSection {
  readonly object: ObjectRef
  readonly anchor: string
  readonly title: string
  /** Abschnittskopf: Art, Kurztext, Fundstelle. */
  readonly facts: readonly Fact[]
  /** „Aufgerufen aus“: the direct Aufrufstellen (ADR 0004); empty if there is none. */
  readonly calledFrom: readonly (readonly Inline[])[]
  readonly body: readonly DocBlock[]
}

export interface DocumentationCounts {
  readonly schemas: number
  readonly pcrs: number
  /**
   * Fehlende Objekte of the whole Stand, as listed in „Hinweise zum Stand“; the Kopf of the document and the dialog
   * name this number.
   */
  readonly missing: number
  /** Contained objects marked „nur über deaktivierte Aufrufe“. */
  readonly onlyViaDeactivated: number
  /** Entries in „Hinweise zum Stand“, which refer to the whole Stand. */
  readonly notes: StandNotesCounts
}

export interface StandNotesCounts {
  /** „Im Stand, aber nicht enthalten“ (only with a Hauptschema as Startobjekt, else 0). */
  readonly notContained: number
  readonly diagnoses: number
}

/**
 * „Hinweise zum Stand“ at the end: Fehlende Objekte, Diagnosen and „Im Stand, aber nicht enthalten“, for the whole
 * Stand. Only groups with entries; without any the document says „keine“ (no empty headings).
 */
export interface StandNotes {
  readonly anchor: string
  readonly title: string
  readonly groups: readonly NoteGroup[]
}

export interface NoteGroup {
  readonly title: string
  readonly entries: readonly (readonly Inline[])[]
}

export interface DocumentStructure {
  readonly title: string
  /** The Stand is the Beispiel (PROJ-11): the Kopf carries the Vermerk „Beispieldaten“ right below the title. */
  readonly example: boolean
  readonly head: readonly Fact[]
  readonly toc: readonly TocEntry[]
  readonly sections: readonly DocSection[]
  readonly notes: StandNotes
  readonly counts: DocumentationCounts
}

/** Sprungmarke of „Hinweise zum Stand“; object anchors always start with their Art, so it cannot collide. */
export const NOTES_ANCHOR = 'hinweise'

/**
 * Sprungmarke of an object: unique per Art + Name, also with special characters. Letters and digits stay, every
 * other UTF-16 code unit becomes `_` plus exactly 4 hex digits (`>ABH` → `pcr-_003eABH`; a character above U+FFFF as
 * its two surrogates), so the code has a fixed width and different names never collide.
 */
export function anchorOf(object: ObjectRef): string {
  const name = object.name
    .split('')
    .map((unit) => (/^[A-Za-z0-9]$/.test(unit) ? unit : `_${unit.charCodeAt(0).toString(16).padStart(4, '0')}`))
    .join('')
  return `${object.kind}-${name}`
}

export function countsOf(stand: Stand, start: ObjectRef, closure: Closure): DocumentationCounts {
  const onlyDeactivated = [
    ...closure.schemas.filter((name) => onlyViaDeactivated(stand, { kind: 'schema', name })),
    ...closure.pcrs.filter((name) => onlyViaDeactivated(stand, { kind: 'pcr', name })),
  ]
  return {
    schemas: closure.schemas.length,
    pcrs: closure.pcrs.length,
    missing: stand.missing.length,
    onlyViaDeactivated: onlyDeactivated.length,
    notes: {
      notContained: notContainedOf(stand, start, closure).length,
      diagnoses: stand.diagnoses.length,
    },
  }
}

/**
 * „Im Stand, aber nicht enthalten“: with a Hauptschema as Startobjekt, every object of the Stand outside its
 * Aufrufhülle (schemas, then PCRs, each by name). Not the same as „nicht aufgerufen“ (PROJ-4). Empty otherwise.
 */
function notContainedOf(stand: Stand, start: ObjectRef, closure: Closure): ObjectRef[] {
  if (start.kind !== 'schema' || !stand.mainSchemas.includes(start.name)) return []
  // PCRs left out by „ohne PCRs“ are left out on purpose, so they are not listed here.
  const outside = (kind: ObjectRef['kind'], names: Iterable<string>): ObjectRef[] =>
    [...names]
      .filter((name) => !closure.contains({ kind, name }) && !closure.omits({ kind, name }))
      .sort(byName)
      .map((name) => ({ kind, name }))
  return [...outside('schema', stand.schemas.keys()), ...outside('pcr', stand.pcrs.keys())]
}

/**
 * Builds the formatneutrale Struktur of the Dokumentation of `start` (which must be defined in the Stand); with
 * „ohne PCRs“ (Schema as Startobjekt only) without the PCRs, and with `example` with the Vermerk „Beispieldaten“.
 */
export function buildStructure(
  stand: Stand,
  start: ObjectRef,
  options: ClosureOptions & { readonly example?: boolean } = {},
): DocumentStructure {
  const closure = closureOf(stand, start, options)
  const t = de.documentation.doc
  // A Sprungmarke only to a contained object; a call to a Fehlendes Objekt or to a PCR left out by „ohne PCRs“ says
  // so (no section, no Sprungmarke).
  const link = (object: ObjectRef, text: string): Inline =>
    closure.contains(object)
      ? { kind: 'link', text, anchor: anchorOf(object) }
      : isMissing(stand, object)
        ? `${text}${t.missingSuffix}`
        : closure.omits(object)
          ? `${text}${t.omittedSuffix}`
          : text
  const objects: ObjectRef[] = [
    ...closure.schemas.map((name): ObjectRef => ({ kind: 'schema', name })),
    ...closure.pcrs.map((name): ObjectRef => ({ kind: 'pcr', name })),
  ]
  const counts = countsOf(stand, start, closure)
  const sections = objects.map((object) => sectionOf(stand, object, link))
  const notes = notesOf(stand, start, closure, link)
  const notesLink: Inline = {
    kind: 'link',
    text: notes.groups.length === 0 ? t.none : t.notesSummary(counts.missing, counts.notes.diagnoses),
    anchor: notes.anchor,
  }
  return {
    title: t.title(start.name),
    example: options.example ?? false,
    head: [
      { label: t.startObject, values: [[link(start, t.section(t.kinds[start.kind], start.name))]] },
      { label: t.exports, values: stand.exports.map((exp) => [t.exportEntry(exp.fileName, exp.date)]) },
      { label: t.counts, values: [[t.countList(counts.schemas, counts.pcrs)]] },
      ...(start.kind === 'schema' && options.withoutPcrs ? [{ label: t.pcrsLabel, values: [[t.pcrsOmitted]] }] : []),
      { label: t.notes, values: [[notesLink]] },
    ],
    toc: [
      ...sections.map((section) => ({ anchor: section.anchor, text: section.title })),
      { anchor: notes.anchor, text: notes.title },
    ],
    sections,
    notes,
    counts,
  }
}

/** „Hinweise zum Stand“ (whole Stand); „Im Stand, aber nicht enthalten“ only with a Hauptschema as Startobjekt. */
function notesOf(stand: Stand, start: ObjectRef, closure: Closure, link: LinkTo): StandNotes {
  const t = de.documentation.doc
  const name = (object: ObjectRef) => t.section(t.kinds[object.kind], object.name)
  const missing = stand.missing.map((object): Inline[] => {
    const callers = uniqueCallers(
      object.callers.map((call) => callerEntry(call.from, call.deactivated)),
      link,
    )
    return [`${name(object)}${t.calledFromPrefix}`, ...callers.flatMap((entry, i) => (i === 0 ? entry : [', ', ...entry]))]
  })
  const diagnoses = stand.diagnoses.map((diagnosis): Inline[] => {
    const sources = diagnosis.sources.map((source) => t.sourceRef(source.fileName, source.line)).join('; ')
    const text = diagnosis.text.trimEnd()
    return [`${de.diagnosisKinds[diagnosis.kind]}, ${sources}${text ? `: ${text}` : ''}`]
  })
  const notContained = notContainedOf(stand, start, closure).map((object): Inline[] => [name(object)])
  const groups: NoteGroup[] = [
    { title: t.missingObjects, entries: missing },
    { title: t.diagnoses, entries: diagnoses },
    { title: t.notContained, entries: notContained },
  ]
  return { anchor: NOTES_ANCHOR, title: t.notes, groups: groups.filter((group) => group.entries.length > 0) }
}

interface CallerEntry {
  readonly caller: ObjectRef
  /** `ZDO0, Zeile 010` or the calling PCR. */
  readonly text: string
  readonly deactivated: boolean
}

/** A calling Schemazeile or PCR as an Aufrufstelle. */
function callerEntry(from: Call['from'], deactivated: boolean): CallerEntry {
  const t = de.documentation.doc
  return from.kind === 'schema-line'
    ? { caller: { kind: 'schema', name: from.schema }, text: t.schemaLine(from.schema, from.lineNo), deactivated }
    : { caller: { kind: 'pcr', name: from.pcr }, text: from.pcr, deactivated }
}

/** Each Aufrufstelle once, a Sprungmarke if the calling object has a section, a deactivated one marked. */
function uniqueCallers(callers: readonly CallerEntry[], link: LinkTo): Inline[][] {
  const t = de.documentation.doc
  const seen = new Set<string>()
  const entries: Inline[][] = []
  for (const { caller, text, deactivated } of callers) {
    const key = `${objectKey(caller)}|${text}|${deactivated}`
    if (seen.has(key)) continue
    seen.add(key)
    const entry = link(caller, text)
    entries.push(deactivated ? [entry, t.deactivatedSuffix] : [entry])
  }
  return entries
}

type LinkTo = (object: ObjectRef, text: string) => Inline

function sectionOf(stand: Stand, object: ObjectRef, link: LinkTo): DocSection {
  const t = de.documentation.doc
  const calledFrom = calledFromOf(stand, object, link)
  if (object.kind === 'schema') {
    const schema = stand.schemas.get(object.name)!
    const main = stand.mainSchemas.includes(schema.name)
    return {
      object,
      anchor: anchorOf(object),
      title: t.section(t.kinds.schema, schema.name),
      facts: [
        { label: t.kind, values: [[kindOf(stand, object, main)]] },
        ...(schema.text ? [{ label: t.shortText, values: [[schema.text]] }] : []),
        { label: t.source, values: [[t.sourceRef(schema.source.fileName, schema.source.line)]] },
      ],
      calledFrom,
      body: [{ kind: 'schema-table', rows: schemaRows(stand, schema, link) }],
    }
  }
  const pcr = stand.pcrs.get(object.name)!
  return {
    object,
    anchor: anchorOf(object),
    title: t.section(t.kinds.pcr, pcr.name),
    facts: [
      { label: t.kind, values: [[kindOf(stand, object, false)]] },
      { label: t.source, values: [[t.sourceRef(pcr.source.fileName, pcr.source.line)]] },
    ],
    calledFrom,
    body: [caseTreeOf(pcr, link)],
  }
}

const isMissing = (stand: Stand, object: ObjectRef) =>
  !(object.kind === 'schema' ? stand.schemas.has(object.name) : stand.pcrs.has(object.name))

/** Art with its Kennzeichen: „Hauptschema“, or „nur über deaktivierte Aufrufe“ as in the Querverweise. */
function kindOf(stand: Stand, object: ObjectRef, main: boolean): string {
  const t = de.documentation.doc
  const marks = [
    ...(main ? [t.main] : []),
    ...(onlyViaDeactivated(stand, object) ? [t.onlyViaDeactivated] : []),
  ]
  return [t.kinds[object.kind], ...marks].join(', ')
}

/** The Fall-Baum as in the PCR-Ansicht (`arrangePcr`, `orderedSubCases`), with all levels expanded. */
function caseTreeOf(pcr: Pcr, link: LinkTo): CaseTree {
  const arranged = arrangePcr(pcr)
  const single = arranged.esgLevel ? undefined : arranged.branches[0]
  const hints = single ? [de.pcrView.allEsg, ...(single.wageTypeLevel ? [] : [de.pcrView.allWageTypes])] : []
  const caseNode = (pcrCase: PcrCase): CaseTreeCase => {
    const label = caseLabelOf(pcrCase)
    return {
      kind: 'case',
      label: label.kind === 'none' ? '' : label.kind === 'otherwise' ? `${OTHERWISE} ${de.pcrView.otherwise}` : `= ${label.text}`,
      operations: pcrCase.operations.map((operation) => operationOf(operation, link)),
      comments: pcrCase.comments,
      empty: isEmptyCase(pcrCase),
      children: orderedSubCases(pcrCase).map(caseNode),
    }
  }
  const branchContent = (branch: ArrangedBranch): CaseTreeNode[] =>
    branch.wageTypeLevel
      ? branch.wageTypes.map((wt) => ({
          kind: 'group',
          label: de.documentation.doc.wageType(wt.wageType),
          ...(wt.others ? { note: de.pcrView.otherWageTypes } : {}),
          children: wt.cases.map(caseNode),
        }))
      : branch.wageTypes.flatMap((wt) => wt.cases.map(caseNode))
  const nodes = single
    ? branchContent(single)
    : arranged.branches.map(
        (branch): CaseTreeGroup => ({
          kind: 'group',
          label: de.pcrView.esg(branch.esg),
          ...(branch.wageTypeLevel ? {} : { note: de.pcrView.allWageTypes }),
          children: branchContent(branch),
        }),
      )
  return { kind: 'case-tree', hints, nodes }
}

/** An operation as in the PCR-Ansicht: name (raw text with „?“ if unknown), operand; `PCY`/`GCY` link the called PCR. */
function operationOf(operation: Operation, link: LinkTo): Inline[] {
  const name = operationNameOf(operation)
  const operand = operandOf(operation)
  if (operand === undefined) return [name]
  if (operand.kind === 'pcr') return [`${name} `, link({ kind: 'pcr', name: operand.name }, operand.name)]
  return [`${name} ${operand.kind === 'wage-type' ? operand.wageType : operand.text}`]
}

/** „Aufgerufen aus“: each direct Aufrufstelle once; a Sprungmarke only if the calling object has a section. */
function calledFromOf(stand: Stand, object: ObjectRef, link: LinkTo): Inline[][] {
  return uniqueCallers(
    callSites(stand, object).sites.map(({ target, deactivated }) => callerEntry(target, deactivated)),
    link,
  )
}

/** All Schemazeilen in order with Klammertiefe, Kennzeichen and Sprungmarken to the called objects. */
function schemaRows(stand: Stand, schema: Schema, link: LinkTo): SchemaRow[] {
  const t = de.documentation.doc
  const depths = depthsOf(schema)
  const calls = callsByCaller(stand).schemaLines
  const unclosed = stand.diagnoses.filter((d) => d.kind === 'unclosed-bracket' && d.subject === schema.name)
  return schema.lines.map((line, index) => {
    const called = calls.get(sourceKey(line.source)) ?? []
    const param = (value: string): Inline => {
      const call = called.find((c) => c.to.name === value.trim())
      return call && value.trim() !== '' ? link(call.to, value.trim()) : value.trim()
    }
    const notes = unclosed.some((d) => sameSource(d.sources[0], line.source)) ? [t.unclosed] : []
    return {
      lineNo: line.lineNo,
      depth: depths[index],
      function: line.function.trim(),
      params: [param(line.par1), param(line.par2), param(line.par3), param(line.par4)],
      text: line.text.trim(),
      deactivated: line.deactivated,
      notes,
    }
  })
}

/**
 * Klammertiefe per line: lines strictly inside a Klammer (between its start and its end, or the end of the schema if it
 * is not closed) are one level deeper; its start, `ELSE` and end lines stay at the Klammer's own level.
 */
function depthsOf(schema: Schema): number[] {
  const depths = schema.lines.map(() => 0)
  const walk = (brackets: readonly Bracket[]) => {
    for (const bracket of brackets) {
      const end = bracket.end ?? schema.lines.length
      for (let i = bracket.start + 1; i < end; i++) if (i !== bracket.else) depths[i]++
      walk(bracket.children)
    }
  }
  walk(schema.brackets)
  return depths
}
