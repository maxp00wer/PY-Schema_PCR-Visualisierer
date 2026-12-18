import { arrangePcr, OTHERWISE, orderedSubCases, type ArrangedBranch } from '@/features/pcr-view/arrange'
import { caseLabelOf, isEmptyCase, operandOf, operationNameOf } from '@/features/pcr-view/case-display'
import { callSites } from '@/features/xref/xref'
import { de } from '@/i18n/de'
import {
  sameSource,
  sourceKey,
  type Bracket,
  type Operation,
  type Pcr,
  type PcrCase,
  type Schema,
  type Stand,
} from '@/model'
import { callsByCaller, closureOf, objectKey, type Closure, type ObjectRef } from './closure'

/**
 * Formatneutrale Struktur of a Dokumentation: Kopf, Inhaltsverzeichnis, one section per object, Hinweise. The
 * renderers (Markdown, later HTML) only lay it out, so both formats always say the same. All texts are final (from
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
  /** Kennzeichen of the line („deaktiviert“, „Klammer nicht geschlossen“). */
  readonly notes: readonly string[]
}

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
  /** Fehlende Objekte called from within the Aufrufhülle. */
  readonly missing: number
}

export interface DocumentStructure {
  readonly title: string
  readonly head: readonly Fact[]
  readonly toc: readonly TocEntry[]
  readonly sections: readonly DocSection[]
  readonly counts: DocumentationCounts
}

/**
 * Sprungmarke of an object: unique per Art + Name, also with special characters. Letters and digits stay, every
 * other character becomes `_` plus its 4-digit hex code (`>ABH` → `pcr-_003eABH`), so different names never collide.
 */
export function anchorOf(object: ObjectRef): string {
  const name = [...object.name]
    .map((char) => (/^[A-Za-z0-9]$/.test(char) ? char : `_${char.codePointAt(0)!.toString(16).padStart(4, '0')}`))
    .join('')
  return `${object.kind}-${name}`
}

export function countsOf(closure: Closure): DocumentationCounts {
  return { schemas: closure.schemas.length, pcrs: closure.pcrs.length, missing: closure.missing.length }
}

/** Builds the formatneutrale Struktur of the Dokumentation of `start` (which must be defined in the Stand). */
export function buildStructure(stand: Stand, start: ObjectRef): DocumentStructure {
  const closure = closureOf(stand, start)
  const t = de.documentation.doc
  const link = (object: ObjectRef, text: string): Inline =>
    closure.contains(object) ? { kind: 'link', text, anchor: anchorOf(object) } : text
  const objects: ObjectRef[] = [
    ...closure.schemas.map((name): ObjectRef => ({ kind: 'schema', name })),
    ...closure.pcrs.map((name): ObjectRef => ({ kind: 'pcr', name })),
  ]
  const counts = countsOf(closure)
  const sections = objects.map((object) => sectionOf(stand, object, link))
  return {
    title: t.title(start.name),
    head: [
      { label: t.startObject, values: [[link(start, t.section(t.kinds[start.kind], start.name))]] },
      { label: t.exports, values: stand.exports.map((exp) => [t.exportEntry(exp.fileName, exp.date)]) },
      { label: t.counts, values: [[t.countList(counts.schemas, counts.pcrs, counts.missing)]] },
    ],
    toc: sections.map((section) => ({ anchor: section.anchor, text: section.title })),
    sections,
    counts,
  }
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
        { label: t.kind, values: [[main ? `${t.kinds.schema}, ${t.main}` : t.kinds.schema]] },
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
      { label: t.kind, values: [[t.kinds.pcr]] },
      { label: t.source, values: [[t.sourceRef(pcr.source.fileName, pcr.source.line)]] },
    ],
    calledFrom,
    body: [caseTreeOf(pcr, link)],
  }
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
  const t = de.documentation.doc
  const seen = new Set<string>()
  const entries: Inline[][] = []
  for (const site of callSites(stand, object).sites) {
    const target = site.target
    const caller: ObjectRef = target.kind === 'schema-line' ? { kind: 'schema', name: target.schema } : { kind: 'pcr', name: target.pcr }
    const text = target.kind === 'schema-line' ? t.schemaLine(target.schema, target.lineNo) : target.pcr
    const key = `${objectKey(caller)}|${text}|${site.deactivated}`
    if (seen.has(key)) continue
    seen.add(key)
    const entry = link(caller, text)
    entries.push(site.deactivated ? [entry, t.deactivatedSuffix] : [entry])
  }
  return entries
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
    const notes = [
      ...(line.deactivated ? [t.deactivated] : []),
      ...(unclosed.some((d) => sameSource(d.sources[0], line.source)) ? [t.unclosed] : []),
    ]
    return {
      lineNo: line.lineNo,
      depth: depths[index],
      function: line.function.trim(),
      params: [param(line.par1), param(line.par2), param(line.par3), param(line.par4)],
      text: line.text.trim(),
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
