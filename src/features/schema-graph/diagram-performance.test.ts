import { describe, expect, it } from 'vitest'
import { emptyStand, type Bracket, type Call, type Pcr, type PcrLine, type Schema, type SchemaLine, type Stand } from '@/model'
import {
  buildDiagram,
  collapseAllBelow,
  expandOneLevel,
  nextNode,
  parentNode,
  type Diagram,
  type DiagramRoot,
  type ExpansionState,
} from './index'

/**
 * Leistungsgrenze (US 68/69): a synthetic Stand, generated here (no real customer schemas).
 *
 * Schema `Lk` (k = 0 … depth-1) has Klammern nested three deep (BLOCK › IF/ELSE › Schleife),
 * a comment, a `PIT` with a three-step `PCY` chain and two `COPY L(k+1)` (one in each path of
 * the Gabelung). Fully expanded it grows with 2^depth, so the diagram must only ever walk the
 * expanded part.
 */
const SOURCE = { fileName: 'synthetic.txt', line: 1 }

function schemaLine(schema: string, no: number, fn: string, par1 = '', text = ''): SchemaLine {
  const lineNo = String(no).padStart(3, '0')
  return {
    schema,
    lineNo,
    function: fn,
    par1,
    par2: '',
    par3: '',
    par4: '',
    deactivated: false,
    text,
    raw: `${schema} ${lineNo} ${fn.padEnd(5)} ${par1}`,
    source: { fileName: SOURCE.fileName, line: no },
  }
}

function pcr(name: string): Pcr {
  const line: PcrLine = {
    pcr: name,
    esg: '*',
    wageType: '****',
    variableKey: '',
    seqNo: '',
    lineType: '',
    operations: [],
    comment: '',
    raw: `${name}*****`,
    source: { fileName: SOURCE.fileName, line: 1 },
  }
  return { name, text: '', lines: [line], branches: [{ esg: '*', lines: [line], wageTypes: [] }], source: line.source, occurrences: [line.source] }
}

function syntheticStand(depth: number, loopLines: number): Stand {
  const schemas = new Map<string, Schema>()
  const calls: Call[] = []
  const pcrs = new Map<string, Pcr>(['PC01', 'PC02', 'PC03'].map((name) => [name, pcr(name)]))
  // PCY chain PC01 → PC02 → PC03.
  calls.push(
    { from: { kind: 'pcr-line', pcr: 'PC01' }, to: { kind: 'pcr', name: 'PC02' }, source: SOURCE, deactivated: false },
    { from: { kind: 'pcr-line', pcr: 'PC02' }, to: { kind: 'pcr', name: 'PC03' }, source: SOURCE, deactivated: false },
  )

  for (let k = 0; k < depth; k++) {
    const name = `L${String(k).padStart(3, '0')}`
    const sub = k + 1 < depth ? `L${String(k + 1).padStart(3, '0')}` : undefined
    const spec: [string, string, string][] = [
      ['COM', '', `Synthetisches Schema ${k}`],
      ['BLOCK', 'BEG', 'Rahmen'],
      ['IF', '', 'Bedingung'],
      [sub ? 'COPY' : 'WPBP', sub ?? '', 'Ja-Pfad'],
      ['ELSE', '', ''],
      [sub ? 'COPY' : 'WPBP', sub ?? '', 'Nein-Pfad'],
      ['ENDIF', '', ''],
      ['LPBEG', 'IT', 'Schleife'],
      ['PIT', 'PC01', 'PCR-Kette'],
      ...Array.from({ length: loopLines }, (_, i): [string, string, string] => ['PRINT', 'NP', `Zeile ${i}`]),
      ['LPEND', '', ''],
      ['BLOCK', 'END', ''],
    ]
    const lines = spec.map(([fn, par1, text], i) => schemaLine(name, i + 1, fn, par1, text))
    const last = lines.length - 1
    const brackets: Bracket[] = [
      {
        kind: 'block',
        start: 1,
        end: last,
        children: [
          { kind: 'if', start: 2, else: 4, end: 6, children: [] },
          { kind: 'loop', start: 7, end: last - 1, children: [] },
        ],
      },
    ]
    schemas.set(name, { name, text: lines[0].text, lines, brackets, source: lines[0].source, occurrences: [lines[0].source] })
    for (const line of lines) {
      const target = line.function === 'COPY' ? 'schema' : line.function === 'PIT' ? 'pcr' : undefined
      if (!target) continue
      calls.push({
        from: { kind: 'schema-line', schema: name, lineNo: line.lineNo },
        to: { kind: target, name: line.par1 },
        source: line.source,
        deactivated: false,
      })
    }
  }
  return { ...emptyStand(), schemas, pcrs, calls, mainSchemas: ['L000'] }
}

const ROOT: DiagramRoot = { kind: 'schema', name: 'L000' }

/** Expands level after level (breadth first) until at least `visible` nodes are shown. */
function expandUntil(stand: Stand, visible: number): ExpansionState {
  let state: ExpansionState = new Set()
  for (;;) {
    const diagram = buildDiagram(stand, ROOT, state)
    if (diagram.nodes.length >= visible) return state
    const collapsed = diagram.nodes.filter((n) => n.expansionKey !== undefined && !n.flags.expanded)
    if (collapsed.length === 0) throw new Error('synthetic Stand too small')
    state = new Set([...state, collapsed[0].expansionKey!])
  }
}

/** Best of a few runs (after a warm-up), in ms: robust against a busy machine. */
function measure(run: () => unknown): number {
  run()
  let best = Infinity
  for (let i = 0; i < 5; i++) {
    const start = performance.now()
    run()
    best = Math.min(best, performance.now() - start)
  }
  return best
}

const LIMIT_MS = 200

describe('Leistungsgrenze: Auf- und Zuklappen bei 2.000 sichtbaren Zeilen', () => {
  const stand = syntheticStand(9, 6)
  const state = expandUntil(stand, 2000)
  const diagram = buildDiagram(stand, ROOT, state)
  const collapsed = diagram.nodes.find((n) => n.expansionKey !== undefined && !n.flags.expanded)!
  const expandedNode = diagram.nodes.filter((n) => n.flags.expanded).at(-1)!

  it('builds a deeply nested diagram with at least 2.000 visible nodes, Rahmen and Gabelungen', () => {
    expect(diagram.nodes.length).toBeGreaterThanOrEqual(2000)
    expect(diagram.frames.length).toBeGreaterThan(100)
    expect(diagram.nodes.filter((n) => n.kind === 'decision').length).toBeGreaterThan(50)
    expect(Math.max(...diagram.nodes.map((n) => n.path.length))).toBeGreaterThanOrEqual(5)
    expect(collapsed).toBeDefined()
  })

  it('expands one more occurrence (Diagramm-Modell incl. Layout) in under 200 ms', () => {
    const more = new Set([...state, collapsed.expansionKey!])
    let result: Diagram | undefined
    expect(measure(() => (result = buildDiagram(stand, ROOT, more)))).toBeLessThan(LIMIT_MS)
    expect(result!.nodes.length).toBeGreaterThan(diagram.nodes.length)
  })

  it('collapses an occurrence in under 200 ms', () => {
    const less = new Set([...state].filter((key) => key !== expandedNode.expansionKey))
    let result: Diagram | undefined
    expect(measure(() => (result = buildDiagram(stand, ROOT, less)))).toBeLessThan(LIMIT_MS)
    expect(result!.nodes.length).toBeLessThan(diagram.nodes.length)
  })

  it('runs „eine Ebene tiefer aufklappen“ and „alles darunter zuklappen“ with the rebuild in under 200 ms', () => {
    const top = diagram.nodes.find((n) => n.flags.expanded)!
    expect(measure(() => buildDiagram(stand, ROOT, expandOneLevel(diagram, state, top.id)))).toBeLessThan(LIMIT_MS)
    expect(measure(() => buildDiagram(stand, ROOT, collapseAllBelow(state, top)))).toBeLessThan(LIMIT_MS)
  })

  it('walks the whole Tastaturreihenfolge quickly', () => {
    const elapsed = measure(() => {
      for (let at = diagram.nodes[0]; at; at = nextNode(diagram, at.id)!) parentNode(diagram, at.id)
    })
    expect(elapsed).toBeLessThan(LIMIT_MS * 5)
  })
})

describe('Leistungsgrenze: Aufwand hängt nur vom aufgeklappten Teil ab', () => {
  it('builds a never expanded schema with 2^40 lines below it at once', () => {
    // Walking the fully expanded schema would never finish.
    const stand = syntheticStand(40, 6)
    const diagram = buildDiagram(stand, ROOT)
    expect(diagram.nodes.length).toBeLessThan(20)
    expect(measure(() => buildDiagram(stand, ROOT))).toBeLessThan(20)
  })

  it('expands one path 40 levels deep without walking the collapsed siblings', () => {
    const stand = syntheticStand(40, 6)
    let state: ExpansionState = new Set()
    for (let level = 0; level < 39; level++) {
      const diagram = buildDiagram(stand, ROOT, state)
      const next = diagram.nodes.find((n) => n.path.length === level && n.lines[0]?.function === 'COPY')!
      state = new Set([...state, next.expansionKey!])
    }
    const diagram = buildDiagram(stand, ROOT, state)
    expect(Math.max(...diagram.nodes.map((n) => n.path.length))).toBe(39)
    expect(measure(() => buildDiagram(stand, ROOT, state))).toBeLessThan(LIMIT_MS)
  })
})
