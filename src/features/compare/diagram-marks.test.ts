import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import {
  buildDiagram,
  callPathKey,
  type Diagram,
  type DiagramMarks,
  type DiagramNode,
  type DiagramRoot,
  type NodeChange,
} from '@/features/schema-graph'
import { frameLabel, nodeLabel } from '@/features/schema-graph/flow-nodes'
import { selectionOf } from '@/features/schema-graph/node-selection'
import { fixture } from '@/test/fixture'
import { compareStands, type Comparison } from './compare'
import { diagramMarksOf } from './diagram-marks'

function standOf(name: string): Stand {
  const result = addExport(emptyStand(), fixture(name))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

const pair = (name: 'schema' | 'graph' | 'deactivated'): Comparison =>
  compareStands(standOf(`compare-${name}-base.fixed.txt`), standOf(`compare-${name}-compare.fixed.txt`))

/** Diagram of the Vergleichsstand with the Vergleichsangaben of `comparison`. */
const diagramOf = (comparison: Comparison, root: DiagramRoot, expanded: readonly string[] = []) =>
  buildDiagram(comparison.compare, root, new Set(expanded), diagramMarksOf(comparison))

const lineNode = (diagram: Diagram, schema: string, lineNo: string): DiagramNode => {
  const found = diagram.nodes.find((n) => n.schema === schema && n.lines.some((l) => l.lineNo === lineNo))
  if (!found) throw new Error(`no node for ${schema} ${lineNo}`)
  return found
}
const pcrNode = (diagram: Diagram, name: string): DiagramNode => {
  const found = diagram.nodes.find((n) => n.kind === 'pcr' && n.pcr === name)
  if (!found) throw new Error(`no PCR node ${name}`)
  return found
}

/** The nodes in flow order as `lineNo` (first line), `−n` for „n Zeilen entfernt“, `root` for the root. */
const sequence = (diagram: Diagram, path: number) =>
  diagram.nodes
    .filter((n) => n.path.length === path)
    .map((n) => (n.kind === 'removed' ? `−${n.removed?.count}` : n.kind === 'schema' ? 'root' : n.lines[0]?.lineNo))

const ZS00: DiagramRoot = { kind: 'schema', name: 'ZS00' }
const ZG00: DiagramRoot = { kind: 'schema', name: 'ZG00' }
const ZG10 = callPathKey([
  { from: { kind: 'schema-line', schema: 'ZG00', lineNo: '002' }, to: { kind: 'schema', name: 'ZG10' } },
])
const ZG20 = callPathKey([
  { from: { kind: 'schema-line', schema: 'ZG00', lineNo: '005' }, to: { kind: 'schema', name: 'ZG20' } },
])

describe('diagramMarksOf + buildDiagram: Markierungen im Ablaufdiagramm des Vergleichsstands', () => {
  it('marks geänderte, neue, nur im Text geänderte, aktivierte and deaktivierte Zeilen', () => {
    const diagram = diagramOf(pair('schema'), ZS00)

    expect(lineNode(diagram, 'ZS00', '004').change).toEqual({ change: 'changed', textOnly: false })
    expect(lineNode(diagram, 'ZS00', '006').change).toEqual({ change: 'added', textOnly: false })
    expect(lineNode(diagram, 'ZS00', '008').change).toEqual({ change: 'changed', textOnly: false, activation: 'deactivated' })
    expect(lineNode(diagram, 'ZS00', '009').change).toEqual({ change: 'changed', textOnly: false, activation: 'activated' })
    expect(lineNode(diagram, 'ZS00', '010').change).toEqual({ change: 'changed', textOnly: true })
    expect(lineNode(diagram, 'ZS00', '015').change).toEqual({ change: 'added', textOnly: false })
    expect(lineNode(diagram, 'ZS00', '003').change).toBeUndefined()
    expect(diagram.nodes[0]?.change).toBeUndefined()
  })

  it('puts „n Zeilen entfernt“ before the node of the next line: at the start, in the middle and at the end', () => {
    const diagram = diagramOf(pair('schema'), ZS00)

    // 011 and 013 are consecutive comments: the Lücke between them splits the Kommentarknoten.
    expect(sequence(diagram, 0)).toEqual([
      'root', '−1', '002', '003', '004', '005', '−1', '006', '007', '008', '009', '010', '011', '−1', '013',
      '014', '015', '016', '017', '018', '019', '020', '021', '022', '023', '−1',
    ])
    const removed = diagram.nodes.filter((n) => n.kind === 'removed').map((n) => n.removed)
    expect(removed).toEqual([
      { count: 1, gapBefore: 0, baseSchema: 'ZS00' },
      { count: 1, gapBefore: 4, baseSchema: 'ZS00' },
      { count: 1, gapBefore: 10, baseSchema: 'ZS00' },
      { count: 1, gapBefore: 21, baseSchema: 'ZS00' },
    ])
  })

  it('gives the marker only a little room between two nodes and no edges of its own', () => {
    const diagram = diagramOf(pair('schema'), ZS00)
    const marker = diagram.nodes.find((n) => n.kind === 'removed' && n.removed?.gapBefore === 4)!
    const before = lineNode(diagram, 'ZS00', '005')
    const after = lineNode(diagram, 'ZS00', '006')

    expect(marker.y).toBeGreaterThan(before.y + before.height)
    expect(marker.y + marker.height).toBeLessThan(after.y)
    expect(diagram.edges.some((e) => e.source === marker.id || e.target === marker.id)).toBe(false)
    // The flow runs on from the node before the Lücke to the node after it.
    expect(diagram.edges.some((e) => e.source === before.id && e.target === after.id)).toBe(true)
  })

  it('marks an aufgeklapptes Unterschema against its own partner, entfernte Zeilen at the end of the Ja-Pfad', () => {
    const diagram = diagramOf(pair('graph'), ZG00, [ZG10])

    expect(lineNode(diagram, 'ZG10', '003').change).toEqual({ change: 'changed', textOnly: false })
    expect(lineNode(diagram, 'ZG10', '001').change).toBeUndefined()
    // Ja-Pfad: PRINT, then the Lücke before ELSE; Nein-Pfad: WPBP; then the Zusammenführung.
    expect(sequence(diagram, 1)).toEqual(['001', '002', '003', '−1', '005', '006'])
    const marker = diagram.nodes.find((n) => n.kind === 'removed')!
    expect(marker.removed).toEqual({ count: 1, gapBefore: 3, baseSchema: 'ZG10' })
    expect(marker.x).toBeLessThan(lineNode(diagram, 'ZG10', '005').x)
  })

  it('marks every line of a neues Unterschema as neu and the new calls in the root', () => {
    const diagram = diagramOf(pair('graph'), ZG00, [ZG20])

    expect(lineNode(diagram, 'ZG00', '005').change).toEqual({ change: 'added', textOnly: false })
    expect(lineNode(diagram, 'ZG20', '001').change).toEqual({ change: 'added', textOnly: false })
    expect(lineNode(diagram, 'ZG20', '002').change).toEqual({ change: 'added', textOnly: false })
    expect(diagram.nodes.some((n) => n.kind === 'removed')).toBe(false)
  })

  it('gives PCR-Knoten their own Änderungsart: geändert, nur Text, neu', () => {
    const diagram = diagramOf(pair('graph'), { kind: 'pcr', name: 'ZGP1' })
    expect(diagram.nodes[0]?.change).toEqual({ change: 'changed', textOnly: false })

    const comparison = pair('graph')
    const marks = diagramMarksOf(comparison)
    expect(marks.pcr('ZGP2')).toEqual({ change: 'changed', textOnly: true })
    expect(marks.pcr('ZGP3')).toEqual({ change: 'added', textOnly: false })
    expect(marks.pcr('ZGP4')).toBeUndefined()

    // A PCR called from a schema line: the Prozessknoten carries the line, the expanded PCR-Knoten the PCR.
    const withIf = diagramOf(comparison, ZG00, [ZG10])
    expect(lineNode(withIf, 'ZG10', '002').change).toBeUndefined()
  })

  it('leaves Nur-Text-Zeilen and Nur-Text-PCRs unmarked with „Nur Text ausblenden“', () => {
    const schemaPair = pair('schema')
    const hidden = diagramMarksOf(schemaPair, undefined, { hideTextOnly: true })
    const diagram = buildDiagram(schemaPair.compare, ZS00, new Set(), hidden)
    expect(lineNode(diagram, 'ZS00', '010').change).toBeUndefined()
    expect(lineNode(diagram, 'ZS00', '004').change).toEqual({ change: 'changed', textOnly: false })

    const marks = diagramMarksOf(pair('graph'), undefined, { hideTextOnly: true })
    expect(marks.pcr('ZGP2')).toBeUndefined()
    expect(marks.pcr('ZGP1')).toEqual({ change: 'changed', textOnly: false })
  })

  it('takes the wirksamen Partner from the given lookup (default: the partner over the name)', () => {
    const comparison = pair('graph')
    const byName = diagramMarksOf(comparison)
    expect(byName.schema('ZG20')?.lines.every((line) => line?.change === 'added')).toBe(true)

    const manual = diagramMarksOf(comparison, (kind, name) => (kind === 'schema' && name === 'ZG20' ? 'ZG10' : undefined))
    const marks = manual.schema('ZG20')
    expect(marks?.baseName).toBe('ZG10')
    expect(marks?.lines).toEqual([{ change: 'added', textOnly: false }, undefined])
    expect(marks?.removedBefore).toEqual([1, 4, 1])
  })

  it('leaves the diagram unchanged without a Vergleich', () => {
    const comparison = pair('schema')
    const plain = buildDiagram(comparison.compare, ZS00)
    expect(plain.nodes.some((n) => n.change !== undefined || n.kind === 'removed')).toBe(false)
    // 011 and 013 stay one Kommentarknoten.
    expect(lineNode(plain, 'ZS00', '011').lines.map((l) => l.lineNo)).toEqual(['011', '013'])
  })

  it('opens the Gegenüberstellung at the Lücke from „n Zeilen entfernt“', () => {
    const comparison = pair('graph')
    const diagram = diagramOf(comparison, ZG00, [ZG10])
    const marker = diagram.nodes.find((n) => n.kind === 'removed')!

    expect(selectionOf(comparison.compare, marker)).toEqual({
      kind: 'comparison',
      objectKind: 'schema',
      baseName: 'ZG10',
      compareName: 'ZG10',
      gapBefore: 3,
    })
  })

  it('names the marks in the accessible text of the nodes', () => {
    const schema = diagramOf(pair('schema'), ZS00)
    expect(nodeLabel(lineNode(schema, 'ZS00', '004'), '')).toMatch(/\ngeändert$/)
    expect(nodeLabel(lineNode(schema, 'ZS00', '006'), '')).toMatch(/\nneu$/)
    expect(nodeLabel(lineNode(schema, 'ZS00', '010'), '')).toMatch(/\ngeändert\nnur Text$/)
    expect(nodeLabel(lineNode(schema, 'ZS00', '008'), '')).toMatch(/Pruefung\ngeändert\ndeaktiviert$/)
    expect(nodeLabel(lineNode(schema, 'ZS00', '009'), '')).toMatch(/\ngeändert\naktiviert$/)
    const marker = schema.nodes.find((n) => n.kind === 'removed')!
    expect(nodeLabel(marker, '')).toBe('1 Zeile entfernt')

    const graph = diagramOf(pair('graph'), { kind: 'pcr', name: 'ZGP1' })
    expect(nodeLabel(pcrNode(graph, 'ZGP1'), '')).toBe('ZGP1\ngeändert')
  })
})

/** How often the word „deaktiviert“ occurs in `text` (not „deaktiviertem“). */
const deactivatedCount = (text: string) => text.match(/\bdeaktiviert\b/g)?.length ?? 0

describe('nodeLabel / frameLabel: „deaktiviert“ of a line deaktiviert im Vergleich', () => {
  // ZQ00: 002 CHECK and 003 BLOCK BEG deaktiviert im Vergleich, 006 ZLIM deaktiviert and nur Text geändert,
  // 007 PRINT deaktiviert and unverändert, 008 OPT neu and deaktiviert, Rahmen 009–011 with nur Text geändertem Ende.
  const diagram = diagramOf(pair('deactivated'), { kind: 'schema', name: 'ZQ00' })

  it('names „deaktiviert“ once, as part of the Vergleichsangabe', () => {
    const label = nodeLabel(lineNode(diagram, 'ZQ00', '002'), '')
    expect(label).toMatch(/Pruefung\ngeändert\ndeaktiviert$/)
    expect(deactivatedCount(label)).toBe(1)
  })

  it('a Klammeranfang deaktiviert im Vergleich forms no Rahmen; its node names „deaktiviert“ once', () => {
    expect(diagram.frames.some((f) => f.lines[0]?.lineNo === '003')).toBe(false)
    const label = nodeLabel(lineNode(diagram, 'ZQ00', '003'), '')
    expect(label).toMatch(/Block\ngeändert\ndeaktiviert$/)
    expect(deactivatedCount(label)).toBe(1)
  })

  it('names the Vergleichsangabe of a Rahmen, „deaktiviert“ once', () => {
    const frame = diagram.frames.find((f) => f.lines[0]?.lineNo === '009')!
    expect(frameLabel(frame)).toBe('Zweiter Block\ngeändert\nnur Text')
    const deactivated = { ...frame, change: { change: 'changed', textOnly: false, activation: 'deactivated' } as const }
    expect(frameLabel(deactivated)).toBe('Zweiter Block\ngeändert\ndeaktiviert')
  })

  it('keeps the status „deaktiviert“ of lines whose Ausführungskennzeichen did not change', () => {
    expect(nodeLabel(lineNode(diagram, 'ZQ00', '006'), '')).toMatch(/\ndeaktiviert\ngeändert\nnur Text$/)
    expect(nodeLabel(lineNode(diagram, 'ZQ00', '007'), '')).toMatch(/\ndeaktiviert$/)
    expect(nodeLabel(lineNode(diagram, 'ZQ00', '008'), '')).toMatch(/\ndeaktiviert\nneu$/)
    for (const lineNo of ['006', '007', '008']) {
      expect(lineNode(diagram, 'ZQ00', lineNo).flags.deactivated).toBe(true)
      expect(deactivatedCount(nodeLabel(lineNode(diagram, 'ZQ00', lineNo), ''))).toBe(1)
    }
  })

  it('keeps the node deaktiviert (gedämpft), only the status text is not repeated', () => {
    expect(lineNode(diagram, 'ZQ00', '002').flags.deactivated).toBe(true)
  })
})

describe('buildDiagram: Änderungsart der schließenden Klammerzeile', () => {
  // ZT50: 002 BLOCK BEG, 003 IF, 005 ELSE, 006 LPBEG, 008 LPEND, 009 ENDIF, 010 BLOCK END.
  const marked = (lines: Record<number, NodeChange>) => {
    const marks: DiagramMarks = {
      schema: (name) =>
        name === 'ZT50'
          ? { lines: Array.from({ length: 11 }, (_, i) => lines[i]), removedBefore: new Array<number>(12).fill(0) }
          : undefined,
      pcr: () => undefined,
    }
    return buildDiagram(standOf('brackets.fixed.txt'), { kind: 'schema', name: 'ZT50' }, new Set(), marks)
  }
  const frameOf = (diagram: Diagram, lineNo: string) => {
    const found = diagram.frames.find((f) => f.lines[0]?.lineNo === lineNo)
    if (!found) throw new Error(`no frame for ${lineNo}`)
    return found
  }

  it('carries a deaktivierte bzw. nur im Text geänderte Endzeile onto its Rahmen', () => {
    const diagram = marked({
      7: { change: 'changed', textOnly: false, activation: 'deactivated' },
      9: { change: 'changed', textOnly: true },
    })

    expect(frameOf(diagram, '006').change).toEqual({ change: 'changed', textOnly: false, activation: 'deactivated' })
    expect(frameOf(diagram, '002').change).toEqual({ change: 'changed', textOnly: true })
  })

  it('marks a geänderte ENDIF at its own Zusammenführung', () => {
    const diagram = marked({ 8: { change: 'changed', textOnly: false } })

    expect(lineNode(diagram, 'ZT50', '009').change).toEqual({ change: 'changed', textOnly: false })
    expect(frameOf(diagram, '002').change).toBeUndefined()
  })
})
