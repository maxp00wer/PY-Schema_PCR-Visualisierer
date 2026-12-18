/**
 * Domain types of the Schema-Lupe (see GLOSSARY.md, ADR 0001).
 *
 * The Stand is the single contract between the RPDASC00 import and every
 * view (diagram, PCR view, cross references, diff). All values are treated
 * as immutable: the import never mutates a Stand, it returns a new one.
 */

/** Fundstelle: a line in an Export (file name + 1-based line number). */
export interface SourceRef {
  readonly fileName: string
  readonly line: number
}

/** Export: one RPDASC00 text file („unkonvertiert“, ADR 0002) that was added to the Stand. */
export interface Export {
  readonly fileName: string
  /** Date from the list header line, as printed (e.g. `01.10.2026`); empty if no header. */
  readonly date: string
  /** List title from the header line (depends on logon language); empty if no header. */
  readonly title: string
  /** Content hash of the raw bytes (used to detect a file loaded twice). */
  readonly hash: string
  readonly lineCount: number
  /** Names of the schemas found in this export (in order of appearance). */
  readonly schemaNames: readonly string[]
  /** Names of the PCRs found in this export (in order of appearance). */
  readonly pcrNames: readonly string[]
}

/** Schemazeile. All fields are kept exactly as printed (trailing blanks removed). */
export interface SchemaLine {
  /** Name of the schema this line belongs to (first field). */
  readonly schema: string
  /** Line number as printed, e.g. `001`. */
  readonly lineNo: string
  /** Funktion, e.g. `COPY`, `PIT`, `COM`, `**`, or empty. */
  readonly function: string
  readonly par1: string
  readonly par2: string
  readonly par3: string
  readonly par4: string
  /** Deaktivierte Schemazeile: `*` in the execution flag (column D). */
  readonly deactivated: boolean
  readonly text: string
  /** Original line text from the export. */
  readonly raw: string
  readonly source: SourceRef
}

/** Kind of a Klammer (bracket) in a schema. */
export type BracketKind = 'block' | 'if' | 'loop'

/**
 * Klammer: a pair of schema lines enclosing other lines. Indices point into
 * `Schema.lines`. Children are brackets nested directly inside.
 */
export interface Bracket {
  readonly kind: BracketKind
  readonly start: number
  /** Index of the closing line; undefined if the bracket is not closed. */
  readonly end?: number
  /** Index of an `ELSE` line (only for `if`). */
  readonly else?: number
  readonly children: readonly Bracket[]
}

/** Schema: named ordered sequence of schema lines. */
export interface Schema {
  readonly name: string
  /** Short description (text of the first schema line that carries a text). */
  readonly text: string
  readonly lines: readonly SchemaLine[]
  /** Top-level brackets of this schema (filled by the bracket rules). */
  readonly brackets: readonly Bracket[]
  /** Authoritative Fundstelle: the first line of the first occurrence. */
  readonly source: SourceRef
  /** Fundstellen of every occurrence (first line of each), first one authoritative. */
  readonly occurrences: readonly SourceRef[]
}

/** Kind of a PCR line (column 18): `D` decision, `P`/`Z` call lines, `*` (meaning open, read like any line), else blank. */
export type PcrLineType = '' | 'D' | 'P' | 'Z' | '*'

/** Operation inside a PCR line, split into name and operand. */
export interface Operation {
  /** Operation name, or the raw field text for an unknown operation. */
  readonly name: string
  readonly operand: string
  readonly known: boolean
  /** Raw 10-character field. */
  readonly raw: string
}

/** PCR-Zeile (raw T52C5 record). */
export interface PcrLine {
  readonly pcr: string
  readonly esg: string
  readonly wageType: string
  readonly variableKey: string
  readonly seqNo: string
  readonly lineType: PcrLineType
  readonly operations: readonly Operation[]
  /** Comment at the end of the line (empty if none). */
  readonly comment: string
  readonly raw: string
  readonly source: SourceRef
}

/** Operation of a Fall, with the Fundstelle of the PCR line it is printed in. */
export interface CaseOperation extends Operation {
  readonly source: SourceRef
}

/**
 * Fall: a node of the Entscheidungsbaum of a PCR – all lines with the same ESG,
 * wage type and variable key (Folgezeilen included), see docs/rpdasc00-format.md,
 * „Entscheidungsbaum einer PCR“. Everything in print order; the view reorders.
 */
export interface PcrCase {
  /** Variablenargument as printed (trailing blanks removed); empty for the case of the wage type. */
  readonly variableKey: string
  /** Ergebnis: last result of the variable key (`1`, `*`, `X*`, `/108` …); empty for an empty variable key. */
  readonly result: string
  /** Operationsfolge: the operations of all lines of the case (Folgezeilen included) in print order. */
  readonly operations: readonly CaseOperation[]
  /** Comments of the lines of the case (non-empty ones, in print order). */
  readonly comments: readonly string[]
  /** The PCR lines of the case (raw text and Fundstellen), in print order. */
  readonly lines: readonly PcrLine[]
  /** Unterfälle in print order. */
  readonly subCases: readonly PcrCase[]
  /**
   * Fall ohne Elternfall: no case has the variable key without its last result. The case
   * hangs below the nearest existing ancestor (or the wage type) and keeps its full variable key.
   */
  readonly withoutParent: boolean
  /** Entscheidungsoperation: the last operation, only for a case with sub-cases (and operations). */
  readonly decision?: CaseOperation
}

/** Lohnartenfeld `****` of a PCR line: „alle Lohnarten“, not a concrete wage type. */
export const ALL_WAGE_TYPES = '****'

/** Lohnart of an ESG branch with its top-level cases (normally exactly one: the empty variable key). */
export interface PcrWageType {
  readonly wageType: string
  readonly cases: readonly PcrCase[]
}

/** Zweig of a PCR: all lines of one ESG variant (in order of appearance). */
export interface PcrBranch {
  readonly esg: string
  readonly lines: readonly PcrLine[]
  /** Entscheidungsbaum of the branch: its wage types in printed order. */
  readonly wageTypes: readonly PcrWageType[]
}

/** PCR (Personalrechenregel), identified by its 4-character name. */
export interface Pcr {
  readonly name: string
  /** RPDASC00 prints no PCR text, so this stays empty for imported PCRs. */
  readonly text: string
  readonly lines: readonly PcrLine[]
  /** ESG variants of this PCR, one branch per ESG in order of first appearance. */
  readonly branches: readonly PcrBranch[]
  readonly source: SourceRef
  readonly occurrences: readonly SourceRef[]
}

/** Kind of object a call points to. */
export type ObjectKind = 'schema' | 'pcr'

/** Aufruf: from a schema line or PCR line to a schema or PCR. */
export interface Call {
  readonly from:
    | { readonly kind: 'schema-line'; readonly schema: string; readonly lineNo: string }
    | { readonly kind: 'pcr-line'; readonly pcr: string }
  readonly to: { readonly kind: ObjectKind; readonly name: string }
  readonly source: SourceRef
  /** Deaktivierter Aufruf (from a deactivated schema line). */
  readonly deactivated: boolean
}

/** Fehlendes Objekt: called in the Stand but not contained in any export. */
export interface MissingObject {
  readonly kind: ObjectKind
  readonly name: string
  readonly callers: readonly Call[]
}

export type DiagnosisKind =
  | 'unknown-line'
  | 'unknown-operation'
  | 'conflict'
  | 'missing-object'
  | 'unclosed-bracket'
  | 'case-without-parent'

export type DiagnosisSeverity = 'info' | 'warning'

/** Diagnose: a finding while reading an export, pointing to one or more Fundstellen. */
export interface Diagnosis {
  readonly kind: DiagnosisKind
  readonly severity: DiagnosisSeverity
  readonly sources: readonly SourceRef[]
  /** Original line text (of the first source). */
  readonly text: string
  /** Name of the affected object (schema, PCR, operation), if any. */
  readonly subject?: string
}

/**
 * Entry of the cross-reference index for an operation or wage type: the PCR
 * line it occurs in (authoritative lines only).
 */
export interface XrefHit {
  readonly pcr: string
  readonly line: PcrLine
  /** Fundstelle of the PCR line. */
  readonly source: SourceRef
  /**
   * „Nur über deaktivierte Aufrufe erreichbar“: reachable from the main schemas,
   * but only via paths that contain a deactivated call. False for objects that
   * are reachable via an active path and for objects that are not reachable at all.
   */
  readonly onlyViaDeactivated: boolean
}

/** Rolle of a wage type: verarbeitet (wage type field) or erzeugt (operand of a writing operation). */
export type WageTypeRole = 'processed' | 'generated'

export interface WageTypeHit extends XrefHit {
  readonly role: WageTypeRole
}

/** Entry of the cross-reference index for a call. */
export interface CallHit extends Call {
  /** The called object is in no export (Fehlendes Objekt). */
  readonly missing: boolean
  /** The calling schema or PCR is reachable from the main schemas only via deactivated calls. */
  readonly onlyViaDeactivated: boolean
}

/** Querverweis-Index (rebuilt for the whole Stand after every addition). Keys in order of first appearance. */
export interface XrefIndex {
  /** Name of the called schema or PCR → its calls. */
  readonly calls: ReadonlyMap<string, readonly CallHit[]>
  /** Operation name (raw text for unknown operations) → PCR lines using it. */
  readonly operations: ReadonlyMap<string, readonly XrefHit[]>
  /** Wage type → PCR lines processing or generating it. */
  readonly wageTypes: ReadonlyMap<string, readonly WageTypeHit[]>
  /**
   * Objects „nur über deaktivierte Aufrufe erreichbar“ (see `XrefHit.onlyViaDeactivated`), as `kind:name`. Query it
   * with `onlyViaDeactivated` from the parser.
   */
  readonly onlyViaDeactivated: ReadonlySet<string>
}

/** Stand: everything merged from one or more exports. */
export interface Stand {
  readonly exports: readonly Export[]
  /** Schemas by name, in order of first appearance. */
  readonly schemas: ReadonlyMap<string, Schema>
  /** PCRs by name, in order of first appearance. */
  readonly pcrs: ReadonlyMap<string, Pcr>
  /** Hauptschemen: names of schemas without an incoming call from a schema line. */
  readonly mainSchemas: readonly string[]
  readonly calls: readonly Call[]
  readonly missing: readonly MissingObject[]
  readonly diagnoses: readonly Diagnosis[]
  readonly index: XrefIndex
}
