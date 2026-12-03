import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type AddExportResult } from '@/parser'
import { fixture } from '@/test/fixture'
import { buildDiagram, callPathKey, type CallStep, type Diagram, type DiagramNode, type DiagramRoot } from './index'
import { selectionOf } from './node-selection'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const diagramStand = (): Stand => accepted(addExport(emptyStand(), fixture('diagram.fixed.txt'))).stand
const ZD00: DiagramRoot = { kind: 'schema', name: 'ZD00' }

const lineNode = (diagram: Diagram, schema: string, lineNo: string): DiagramNode => {
  const found = diagram.nodes.find((n) => n.schema === schema && n.lines.some((l) => l.lineNo === lineNo))
  if (!found) throw new Error(`no node for ${schema} ${lineNo}`)
  return found
}

describe('selectionOf: Klick im Diagramm → Detailauswahl', () => {
  it('selects the called sub-schema or PCR of a calling line', () => {
    const stand = diagramStand()
    const diagram = buildDiagram(stand, ZD00)
    expect(selectionOf(stand, lineNode(diagram, 'ZD00', '005'))).toEqual({ kind: 'schema', name: 'ZD10' })
    expect(selectionOf(stand, lineNode(diagram, 'ZD00', '012'))).toEqual({ kind: 'pcr', name: 'ZDP2' })
    // IF with a PCR: the Entscheidungsknoten selects the PCR.
    expect(selectionOf(stand, lineNode(diagram, 'ZD00', '011'))).toEqual({ kind: 'pcr', name: 'ZDP1' })
  })

  it('selects a Fehlendes Objekt for a call to a missing schema or PCR', () => {
    const stand = diagramStand()
    const diagram = buildDiagram(stand, ZD00)
    expect(selectionOf(stand, lineNode(diagram, 'ZD00', '024'))).toEqual({
      kind: 'missing',
      objectKind: 'schema',
      name: 'ZD99',
    })
    expect(selectionOf(stand, lineNode(diagram, 'ZD00', '025'))).toEqual({
      kind: 'missing',
      objectKind: 'pcr',
      name: 'ZDP9',
    })
  })

  it('selects the Schemazeile for a line without call, a comment and a Zusammenführung', () => {
    const stand = diagramStand()
    const diagram = buildDiagram(stand, ZD00)
    expect(selectionOf(stand, lineNode(diagram, 'ZD00', '007'))).toEqual({
      kind: 'schema-line',
      schema: 'ZD00',
      lineNo: '007',
    })
    // A Kommentarknoten stands for lines 001–003 and selects its first line.
    expect(selectionOf(stand, lineNode(diagram, 'ZD00', '002'))).toEqual({
      kind: 'schema-line',
      schema: 'ZD00',
      lineNo: '001',
    })
    const merge = diagram.nodes.find((n) => n.kind === 'merge' && n.lines[0]?.lineNo === '015')
    expect(merge && selectionOf(stand, merge)).toEqual({ kind: 'schema-line', schema: 'ZD00', lineNo: '015' })
  })

  it('selects the root schema of an Ablaufdiagramm', () => {
    const stand = diagramStand()
    const root = buildDiagram(stand, ZD00).nodes[0]
    expect(selectionOf(stand, root)).toEqual({ kind: 'schema', name: 'ZD00' })
  })

  it('selects a PCR node called by a PCR together with the calling lines of the parent PCR', () => {
    const stand = diagramStand()
    const step: CallStep = {
      from: { kind: 'schema-line', schema: 'ZD00', lineNo: '012' },
      to: { kind: 'pcr', name: 'ZDP2' },
    }
    const diagram = buildDiagram(stand, ZD00, new Set([callPathKey([step])]))
    const zdp3 = diagram.nodes.find((n) => n.pcr === 'ZDP3')!
    const selection = selectionOf(stand, zdp3)
    expect(selection).toMatchObject({ kind: 'pcr', name: 'ZDP3' })
    expect(selection.kind === 'pcr' && selection.callers?.map((l) => [l.pcr, l.esg])).toEqual([
      ['ZDP2', '*'],
      ['ZDP2', '1'],
    ])
    // The root of a PCR-Aufrufbaum has no calling lines.
    const tree = buildDiagram(stand, { kind: 'pcr', name: 'ZDP2' })
    expect(selectionOf(stand, tree.nodes[0])).toEqual({ kind: 'pcr', name: 'ZDP2' })
  })
})
