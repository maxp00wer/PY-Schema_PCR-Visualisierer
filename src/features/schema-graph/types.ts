import type { Call, PcrLine, SchemaLine } from '@/model'

/** Diagrammwurzel: the schema (Ablaufdiagramm) or PCR (PCR-Aufrufbaum) a diagram starts from. */
export interface DiagramRoot {
  readonly kind: 'schema' | 'pcr'
  readonly name: string
}

/**
 * One step of an Aufrufpfad: from a schema line (schema + line number) or from a
 * PCR to the called schema or PCR.
 */
export type CallStep =
  | {
      readonly from: { readonly kind: 'schema-line'; readonly schema: string; readonly lineNo: string }
      readonly to: { readonly kind: 'schema' | 'pcr'; readonly name: string }
    }
  | {
      readonly from: { readonly kind: 'pcr'; readonly pcr: string }
      readonly to: { readonly kind: 'pcr'; readonly name: string }
    }

/** Aufrufpfad: the chain of calls from the Diagrammwurzel to a place in the diagram (empty = the root itself). */
export type CallPath = readonly CallStep[]

/**
 * Klappzustand: the set of expanded occurrences, each addressed by the key of
 * its Aufrufpfad (see `callPathKey`). Keys whose path does not exist are ignored.
 */
export type ExpansionState = ReadonlySet<string>

/**
 * Kind of a diagram node:
 * - `schema`: the root of an Ablaufdiagramm (badge SCH/USC)
 * - `process`: a schema line (Prozessknoten)
 * - `decision`: an `IF` line (Entscheidungsknoten)
 * - `comment`: consecutive `COM`/`**` lines
 * - `pcr`: a PCR (PCR-Aufrufbaum, expanded PCR calls)
 * - `merge`: the Zusammenführung at `ENDIF`
 * - `removed`: Vergleich only, the marker „n Zeilen entfernt“ at a Lücke between two nodes (no edges of its own)
 */
export type DiagramNodeKind = 'schema' | 'process' | 'decision' | 'comment' | 'pcr' | 'merge' | 'removed'

/** Vergleichsangabe of a node or Rahmen: its Änderungsart against the wirksamen Partner (only during a Vergleich). */
export interface NodeChange {
  readonly change: 'added' | 'changed'
  /** „nur Text“: only the text (comments of a PCR) differs. */
  readonly textOnly: boolean
  /** The Ausführungskennzeichen differs: the line was aktiviert resp. deaktiviert. */
  readonly activation?: 'activated' | 'deactivated'
}

/** Vergleichsangaben of one schema of the Vergleichsstand against its wirksamen Partner. */
export interface SchemaMarks {
  /** Name of the partner in the Ausgangsstand (target of „n Zeilen entfernt“); absent for a neues Schema. */
  readonly baseName?: string
  /** Change per line (index as in `Schema.lines`), undefined for an unveränderte Zeile. */
  readonly lines: readonly (NodeChange | undefined)[]
  /** Entfernte Zeilen per Lücke: index `i` before line `i`, index `lines.length` at the end. */
  readonly removedBefore: readonly number[]
}

/**
 * Vergleichsangaben for the diagram of the Vergleichsstand (ADR 0005). The diagram itself knows nothing of a
 * Vergleich: it asks per schema and per PCR, the Baustein Vergleich answers (against the wirksamen Partner).
 */
export interface DiagramMarks {
  /** Undefined: nothing to mark (e.g. nicht vergleichbar). */
  readonly schema: (name: string) => SchemaMarks | undefined
  /** Undefined: unverändert or nothing to mark. */
  readonly pcr: (name: string) => NodeChange | undefined
  /** „Änderungen darunter“ per called object (absent: no such hints). */
  readonly changesBelow?: ChangesBelow
}

/** „Änderungen darunter“ per object of the Vergleichsstand (Art + Name), computed once per Vergleich. */
export interface ChangesBelow {
  /** Something below the object in its Aufrufbaum differs (the object itself not counted). */
  readonly below: (kind: 'schema' | 'pcr', name: string) => boolean
  /** The object itself or something below it differs: a zugeklappter Aufruf of it hides Abweichungen. */
  readonly within: (kind: 'schema' | 'pcr', name: string) => boolean
}

/** The Lücke a `removed` node stands for. */
export interface RemovedGap {
  /** Number of entfernten Zeilen. */
  readonly count: number
  /** Index of the line of the Vergleichsstand the Lücke lies before (`lines.length`: at the end). */
  readonly gapBefore: number
  /** Partner schema in the Ausgangsstand (for the jump to the Gegenüberstellung). */
  readonly baseSchema: string
}

/** Status flags of a node. All false/0 unless the node has that property. */
export interface NodeFlags {
  /** The root schema is a Hauptschema (badge SCH instead of USC). */
  readonly main: boolean
  /** The node calls at least one schema or PCR (from the calls in the Stand). */
  readonly calling: boolean
  /** The node can be expanded (has content, not missing, not recursive). */
  readonly expandable: boolean
  /** The node is expanded in the Klappzustand. */
  readonly expanded: boolean
  /** Deaktivierte Schemazeile (or deactivated call). */
  readonly deactivated: boolean
  /** The node lies below a deactivated call. */
  readonly underDeactivated: boolean
  /** The node calls a Fehlendes Objekt (or is one). */
  readonly missing: boolean
  /** Rekursiver Aufruf: the target already is in the Aufrufpfad. */
  readonly recursive: boolean
  /** Number of calls a PCR node stands for („n Aufrufe“): the lines of the calling PCR that call it. */
  readonly callCount: number
  /** Number of ESG branches of a PCR node. */
  readonly branchCount: number
  /**
   * The Klammer of this element is not closed (set on its Rahmen or Entscheidungsknoten):
   * it reaches to the end of the schema.
   */
  readonly unclosed: boolean
  /**
   * Vergleich: „Änderungen darunter“ at a zugeklappten Aufruf (not expanded, not recursive): something in the
   * Aufrufbaum of the called object (a called schema or PCR itself included; for a PCR node: what it calls) differs.
   */
  readonly changesBelow: boolean
}

/** Positioned node of the diagram. Coordinates are diagram units (px at 100 % zoom), top-left corner. */
export interface DiagramNode {
  /** Stable id: unique in the diagram, equal for equal input. */
  readonly id: string
  readonly kind: DiagramNodeKind
  /** Aufrufpfad of the schema or PCR the node belongs to. */
  readonly path: CallPath
  /** Schema the node belongs to (root schema node and schema line nodes). */
  readonly schema?: string
  /**
   * Referenced schema line(s): one for a process or decision node (the `IF`) and for a merge node
   * (the `ENDIF`, whose text is its label), several for a comment node, none for the root.
   */
  readonly lines: readonly SchemaLine[]
  /** PCR of a PCR node. */
  readonly pcr?: string
  /**
   * Calls from this node's line(s), as in the Stand. For a PCR node: the `PCY`/`GCY` calls of its
   * PCR (empty if the PCR is missing).
   */
  readonly calls: readonly Call[]
  /**
   * PCR node called by a PCR: the lines of the calling PCR that call this PCR (one per Aufruf,
   * in order). Absent for the root and for PCR nodes called from a schema line.
   */
  readonly callers?: readonly PcrLine[]
  /**
   * Key (see `callPathKey`) of the occurrence this node expands: present exactly when the
   * node is expandable. Adding it to the Klappzustand expands the node, removing it collapses it.
   */
  readonly expansionKey?: string
  readonly flags: NodeFlags
  /** Vergleich: Änderungsart of the node's line(s) resp. of its PCR; absent if unverändert or outside a Vergleich. */
  readonly change?: NodeChange
  /** `removed` node: the Lücke it stands for. */
  readonly removed?: RemovedGap
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * Kind of an edge:
 * - `flow`: from one node to the next
 * - `yes` / `no`: from an Entscheidungsknoten into its Ja- or Nein-Pfad (an empty path runs straight on)
 * - `loop`: Rücksprungkante of a Schleife, from the end of its content back to the first node
 */
export type DiagramEdgeKind = 'flow' | 'yes' | 'no' | 'loop'

export interface DiagramEdge {
  readonly id: string
  readonly kind: DiagramEdgeKind
  readonly source: string
  readonly target: string
  /** Drawn dashed (into a deactivated line). */
  readonly deactivated: boolean
  /** The `ELSE` line whose text labels a `no` edge (absent for an `IF` without `ELSE`). */
  readonly line?: SchemaLine
}

/** Kind of a Rahmen: `BLOCK BEG`/`END` or `LPBEG`/`LPEND` (Schleife). */
export type DiagramFrameKind = 'block' | 'loop'

/** Positioned Rahmen around the nodes of a Klammer. */
export interface DiagramFrame {
  readonly id: string
  readonly kind: DiagramFrameKind
  readonly path: CallPath
  /**
   * The opening line (title: text of `BLOCK BEG`, Par1–Par4 and text of `LPBEG`) and, if
   * closed, the closing line.
   */
  readonly lines: readonly SchemaLine[]
  readonly flags: NodeFlags
  /** Vergleich: Änderungsart of the opening and the closing line. */
  readonly change?: NodeChange
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** Angeordnetes Diagramm: positioned nodes, frames and edges, nodes in flow order (top to bottom). */
export interface Diagram {
  readonly root: DiagramRoot
  readonly nodes: readonly DiagramNode[]
  /** Rahmen, outer before inner. */
  readonly frames: readonly DiagramFrame[]
  readonly edges: readonly DiagramEdge[]
  readonly width: number
  readonly height: number
}
