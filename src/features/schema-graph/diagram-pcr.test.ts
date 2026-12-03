import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type AddExportResult } from '@/parser'
import { fixture } from '@/test/fixture'
import { buildDiagram, callPathKey, type CallStep, type Diagram, type DiagramNode, type DiagramRoot } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const diagramStand = (): Stand => accepted(addExport(emptyStand(), fixture('diagram.fixed.txt'))).stand

const ZD00: DiagramRoot = { kind: 'schema', name: 'ZD00' }

/** Step from a schema line to a PCR. */
const fromLine = (schema: string, lineNo: string, pcr: string): CallStep => ({
  from: { kind: 'schema-line', schema, lineNo },
  to: { kind: 'pcr', name: pcr },
})
/** Step from a PCR to a PCR (PCY/GCY). */
const fromPcr = (pcr: string, target: string): CallStep => ({
  from: { kind: 'pcr', pcr },
  to: { kind: 'pcr', name: target },
})
const key = (...steps: CallStep[]) => callPathKey(steps)

const lineNode = (diagram: Diagram, schema: string, lineNo: string): DiagramNode => {
  const found = diagram.nodes.filter((n) => n.schema === schema && n.lines[0]?.lineNo === lineNo)
  expect(found).toHaveLength(1)
  return found[0]
}
const pcrNodes = (diagram: Diagram) => diagram.nodes.filter((n) => n.kind === 'pcr')
const pcrNode = (diagram: Diagram, name: string): DiagramNode => {
  const found = pcrNodes(diagram).filter((n) => n.pcr === name)
  expect(found).toHaveLength(1)
  return found[0]
}

describe('buildDiagram: PCR-Aufrufe aufklappen', () => {
  it('expands a line with one PCR call into the PCRs it calls per PCY/GCY, along the three-level PCY chain', () => {
    const stand = diagramStand()
    const collapsed = buildDiagram(stand, ZD00)
    const pit = lineNode(collapsed, 'ZD00', '012')
    expect(pit.flags).toMatchObject({ calling: true, expandable: true, expanded: false })
    expect(pit.expansionKey).toBe(key(fromLine('ZD00', '012', 'ZDP2')))
    expect(pcrNodes(collapsed)).toHaveLength(0)

    const toZdp2 = fromLine('ZD00', '012', 'ZDP2')
    const level1 = buildDiagram(stand, ZD00, new Set([key(toZdp2)]))
    // ZDP2 calls ZDP3 from two lines: one PCR node, „2 Aufrufe“.
    const zdp3 = pcrNode(level1, 'ZDP3')
    expect(zdp3.flags).toMatchObject({ expandable: true, expanded: false, callCount: 2, branchCount: 1 })
    expect(zdp3.path).toEqual([toZdp2, fromPcr('ZDP2', 'ZDP3')])
    expect(zdp3.callers?.map((l) => l.pcr)).toEqual(['ZDP2', 'ZDP2'])
    expect(zdp3.callers?.map((l) => l.esg)).toEqual(['*', '1'])
    expect(zdp3.x).toBeGreaterThan(lineNode(level1, 'ZD00', '012').x)
    expect(zdp3.y).toBeGreaterThan(lineNode(level1, 'ZD00', '012').y)

    const level3 = buildDiagram(
      stand,
      ZD00,
      new Set([key(toZdp2), key(toZdp2, fromPcr('ZDP2', 'ZDP3'))]),
    )
    expect(pcrNode(level3, 'ZDP3').flags.expanded).toBe(true)
    const zdp4 = pcrNode(level3, 'ZDP4')
    expect(zdp4.flags).toMatchObject({ callCount: 1, expandable: false, missing: false, recursive: false })
    expect(zdp4.expansionKey).toBeUndefined()
    expect(zdp4.x).toBeGreaterThan(pcrNode(level3, 'ZDP3').x)
  })

  it('shows both PCRs of a line with two PCR calls as single expandable PCR nodes', () => {
    const stand = diagramStand()
    const collapsed = buildDiagram(stand, ZD00)
    const zkun = lineNode(collapsed, 'ZD00', '020')
    expect(zkun.flags).toMatchObject({ calling: true, expandable: true })
    const lineKey = zkun.expansionKey!
    expect(lineKey).toBeDefined()

    const diagram = buildDiagram(stand, ZD00, new Set([lineKey]))
    expect(pcrNodes(diagram).map((n) => n.pcr)).toEqual(['ZDPA', 'ZDPB'])
    expect(pcrNode(diagram, 'ZDPA').flags).toMatchObject({ expandable: false })
    const zdpb = pcrNode(diagram, 'ZDPB')
    expect(zdpb.flags).toMatchObject({ expandable: true, expanded: false })
    expect(zdpb.expansionKey).toBe(key(fromLine('ZD00', '020', 'ZDPB')))

    const deeper = buildDiagram(stand, ZD00, new Set([lineKey, zdpb.expansionKey!]))
    expect(pcrNodes(deeper).map((n) => n.pcr)).toEqual(['ZDPA', 'ZDPB', 'ZDP7'])
  })

  it('makes an IF with a PCR in Par1 a decision node that can be expanded as well', () => {
    const stand = diagramStand()
    const decision = lineNode(buildDiagram(stand, ZD00), 'ZD00', '011')
    expect(decision).toMatchObject({ kind: 'decision', flags: { calling: true, expandable: true } })

    const diagram = buildDiagram(stand, ZD00, new Set([decision.expansionKey!]))
    const expanded = lineNode(diagram, 'ZD00', '011')
    const zdp5 = pcrNode(diagram, 'ZDP5')
    expect(zdp5.y).toBeGreaterThan(expanded.y)
    // The Ja- and Nein-Pfad still leave the decision.
    const yes = lineNode(diagram, 'ZD00', '012')
    const no = lineNode(diagram, 'ZD00', '014')
    expect(diagram.edges.find((e) => e.source === expanded.id && e.target === yes.id)).toMatchObject({ kind: 'yes' })
    expect(diagram.edges.find((e) => e.source === expanded.id && e.target === no.id)).toMatchObject({ kind: 'no' })
  })

  it('gives a line whose PCR calls no further PCR no Aufklapp-Pfeil', () => {
    const diagram = buildDiagram(diagramStand(), ZD00)
    const ifZdp5 = lineNode(diagram, 'ZD00', '016')
    expect(ifZdp5.flags).toMatchObject({ calling: true, expandable: false })
    expect(ifZdp5.expansionKey).toBeUndefined()
  })

  it('shows a call of a missing PCR as missing and not expandable', () => {
    const missingKey = key(fromLine('ZD00', '025', 'ZDP9'))
    const diagram = buildDiagram(diagramStand(), ZD00, new Set([missingKey]))
    const pit = lineNode(diagram, 'ZD00', '025')
    expect(pit.flags).toMatchObject({ calling: true, missing: true, expandable: false, expanded: false })
    expect(pit.expansionKey).toBeUndefined()
  })

  it('marks a PCR calling itself per GCY as recursive and not expandable', () => {
    const stand = diagramStand()
    const toZdp6 = fromLine('ZD00', '017', 'ZDP6')
    const actio = lineNode(buildDiagram(stand, ZD00), 'ZD00', '017')
    expect(actio.flags.expandable).toBe(true)

    const diagram = buildDiagram(stand, ZD00, new Set([key(toZdp6), key(toZdp6, fromPcr('ZDP6', 'ZDP6'))]))
    const self = pcrNode(diagram, 'ZDP6')
    expect(self.flags).toMatchObject({ recursive: true, expandable: false, expanded: false })
    expect(self.expansionKey).toBeUndefined()
  })

  it('dims PCRs below a deactivated call', () => {
    const stand = diagramStand()
    const toZd20 = callPathKey([
      { from: { kind: 'schema-line', schema: 'ZD00', lineNo: '023' }, to: { kind: 'schema', name: 'ZD20' } },
    ])
    const pit = lineNode(buildDiagram(stand, ZD00, new Set([toZd20])), 'ZD20', '002')
    // ZDP4 calls nothing: nothing to expand there. ZDPB under the active loop is not dimmed.
    expect(pit.flags).toMatchObject({ underDeactivated: true, expandable: false })
    const zkunKey = lineNode(buildDiagram(stand, ZD00), 'ZD00', '020').expansionKey!
    for (const node of pcrNodes(buildDiagram(stand, ZD00, new Set([zkunKey])))) {
      expect(node.flags.underDeactivated).toBe(false)
    }
  })
})

describe('buildDiagram: PCR-Aufrufbaum', () => {
  it('shows the PCR as root with its called PCRs below, each target once in order of the first call', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'pcr', name: 'ZDP2' })

    expect(diagram.nodes[0]).toMatchObject({ kind: 'pcr', pcr: 'ZDP2', path: [], flags: { branchCount: 2, calling: true } })
    expect(diagram.nodes.map((n) => n.pcr)).toEqual(['ZDP2', 'ZDP3'])
    const zdp3 = pcrNode(diagram, 'ZDP3')
    expect(zdp3.flags).toMatchObject({ callCount: 2, expandable: true, expanded: false })
    expect(zdp3.expansionKey).toBe(key(fromPcr('ZDP2', 'ZDP3')))
    expect(diagram.edges.find((e) => e.source === diagram.nodes[0].id && e.target === zdp3.id)).toBeDefined()

    const expanded = buildDiagram(diagramStand(), { kind: 'pcr', name: 'ZDP2' }, new Set([zdp3.expansionKey!]))
    expect(expanded.nodes.map((n) => n.pcr)).toEqual(['ZDP2', 'ZDP3', 'ZDP4'])
  })

  it('treats recursion and missing PCRs in the PCR-Aufrufbaum as in the Ablaufdiagramm', () => {
    const stand = diagramStand()
    const self = buildDiagram(stand, { kind: 'pcr', name: 'ZDP6' })
    expect(self.nodes[1]).toMatchObject({ pcr: 'ZDP6', flags: { recursive: true, expandable: false } })

    // ZDP7 → ZDP8 → ZDP7: the root is on the Aufrufpfad.
    const zdp7 = buildDiagram(stand, { kind: 'pcr', name: 'ZDP7' }, new Set([key(fromPcr('ZDP7', 'ZDP8'))]))
    expect(zdp7.nodes.map((n) => n.pcr)).toEqual(['ZDP7', 'ZDP8', 'ZDP7'])
    expect(zdp7.nodes[2].flags).toMatchObject({ recursive: true, expandable: false })

    const withMissing = accepted(addExport(emptyStand(), fixture('pcr-calls.fixed.txt'))).stand
    const zp62 = buildDiagram(withMissing, { kind: 'pcr', name: 'ZP62' })
    expect(zp62.nodes[1]).toMatchObject({ pcr: 'ZP65', flags: { missing: true, expandable: false } })
  })

  it('gives a PCR root without PCR calls no children', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'pcr', name: 'ZDP4' })
    expect(diagram.nodes.map((n) => n.pcr)).toEqual(['ZDP4'])
    expect(diagram.nodes[0].flags.calling).toBe(false)
  })
})
