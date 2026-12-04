import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type AddExportResult } from '@/parser'
import { fixture } from '@/test/fixture'
import { buildDiagram, callPathKey, type Diagram, type DiagramNode, type DiagramRoot } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = (...names: string[]): Stand =>
  names.reduce((stand, name) => accepted(addExport(stand, fixture(name))).stand, emptyStand())

const ZD00: DiagramRoot = { kind: 'schema', name: 'ZD00' }
const diagramStand = () => load('diagram.fixed.txt')

/** Key of the occurrence reached from the schema lines `steps` (schema, line number, called schema). */
const key = (...steps: [string, string, string][]) =>
  callPathKey(
    steps.map(([schema, lineNo, target]) => ({
      from: { kind: 'schema-line' as const, schema, lineNo },
      to: { kind: 'schema' as const, name: target },
    })),
  )

/** Schema and line number of every line node, in flow order. */
const flowOrder = (diagram: Diagram) =>
  diagram.nodes.filter((n) => n.kind !== 'schema').map((n) => `${n.schema} ${n.lines[0].lineNo}`)

/** The node(s) of a schema line (several if the schema is expanded at several places). */
const nodesAt = (diagram: Diagram, schema: string, lineNo: string) =>
  diagram.nodes.filter((n) => n.schema === schema && n.lines[0]?.lineNo === lineNo)
const nodeAt = (diagram: Diagram, schema: string, lineNo: string): DiagramNode => {
  const found = nodesAt(diagram, schema, lineNo)
  expect(found).toHaveLength(1)
  return found[0]
}

describe('buildDiagram: aufklappbare Schema-Aufrufe', () => {
  it('marks a line with a Schema-Aufruf as calling and expandable, and starts completely collapsed', () => {
    const diagram = buildDiagram(diagramStand(), ZD00)

    const copy = nodeAt(diagram, 'ZD00', '005')
    expect(copy.flags).toMatchObject({ calling: true, expandable: true, expanded: false })
    expect(copy.expansionKey).toBe(key(['ZD00', '005', 'ZD10']))
    expect(nodesAt(diagram, 'ZD10', '002')).toHaveLength(0)
    // Lines without a call have nothing to expand.
    const print = nodeAt(diagram, 'ZD00', '007')
    expect(print.flags).toMatchObject({ calling: false, expandable: false })
    expect(print.expansionKey).toBeUndefined()
  })

  it('shows the lines of the Unterschema indented directly below the expanded line and joins them into the flow', () => {
    const stand = diagramStand()
    const collapsed = buildDiagram(stand, ZD00)
    const diagram = buildDiagram(stand, ZD00, new Set([key(['ZD00', '005', 'ZD10'])]))

    const copy = nodeAt(diagram, 'ZD00', '005')
    expect(copy.flags.expanded).toBe(true)
    expect(flowOrder(diagram).slice(0, 5)).toEqual(['ZD00 001', 'ZD00 005', 'ZD10 001', 'ZD10 002', 'ZD10 003'])
    const children = ['001', '002', '003'].map((lineNo) => nodeAt(diagram, 'ZD10', lineNo))
    for (const child of children) {
      expect(child.x).toBeGreaterThan(copy.x)
      expect(child.y).toBeGreaterThan(copy.y)
      expect(child.path).toEqual([
        { from: { kind: 'schema-line', schema: 'ZD00', lineNo: '005' }, to: { kind: 'schema', name: 'ZD10' } },
      ])
    }
    // The flow runs from the call into the Unterschema and from its end on to the next line.
    const next = nodeAt(diagram, 'ZD00', '007')
    const edge = (from: DiagramNode, to: DiagramNode) => diagram.edges.find((e) => e.source === from.id && e.target === to.id)
    expect(edge(copy, children[0])).toMatchObject({ kind: 'flow' })
    expect(edge(children[2], next)).toMatchObject({ kind: 'flow' })
    expect(next.y).toBeGreaterThan(children[2].y + children[2].height)

    // Collapsing removes the lines again.
    expect(collapsed.nodes.some((n) => n.schema === 'ZD10')).toBe(false)
  })

  it('expands a Unterschema called at two places independently at each place', () => {
    const stand = diagramStand()
    const first = key(['ZD00', '005', 'ZD10'])
    const second = key(['ZD00', '014', 'ZD10'])

    const onlyFirst = buildDiagram(stand, ZD00, new Set([first]))
    expect(nodesAt(onlyFirst, 'ZD10', '002')).toHaveLength(1)
    expect(nodeAt(onlyFirst, 'ZD00', '014').flags).toMatchObject({ expandable: true, expanded: false })
    expect(nodeAt(onlyFirst, 'ZD00', '014').expansionKey).toBe(second)

    const onlySecond = buildDiagram(stand, ZD00, new Set([second]))
    const inNoPath = nodeAt(onlySecond, 'ZD10', '002')
    expect(inNoPath.x).toBeGreaterThan(nodeAt(onlySecond, 'ZD00', '014').x)
    expect(nodeAt(onlySecond, 'ZD00', '005').flags.expanded).toBe(false)

    const both = buildDiagram(stand, ZD00, new Set([first, second]))
    const occurrences = nodesAt(both, 'ZD10', '002')
    expect(occurrences).toHaveLength(2)
    expect(new Set(both.nodes.map((n) => n.id)).size).toBe(both.nodes.length)
  })

  it('keeps a deactivated call expandable and marks everything below it as under a deactivated call', () => {
    const stand = diagramStand()
    const collapsed = buildDiagram(stand, ZD00)
    expect(nodeAt(collapsed, 'ZD00', '023').flags).toMatchObject({ deactivated: true, expandable: true })

    const diagram = buildDiagram(stand, ZD00, new Set([key(['ZD00', '023', 'ZD20'])]))
    const children = diagram.nodes.filter((n) => n.schema === 'ZD20')
    expect(children.map((n) => n.lines[0].lineNo)).toEqual(['001', '002'])
    for (const child of children) expect(child.flags.underDeactivated).toBe(true)
    // The edges into the group are drawn dashed, the lines after the call are not under it.
    for (const child of children) {
      expect(diagram.edges.filter((e) => e.target === child.id).every((e) => e.deactivated)).toBe(true)
    }
    expect(nodeAt(diagram, 'ZD00', '024').flags.underDeactivated).toBe(false)
    expect(nodeAt(diagram, 'ZD00', '005').flags.underDeactivated).toBe(false)
  })

  it('shows a call of a missing Unterschema as missing and not expandable, even if its key is in the Klappzustand', () => {
    const diagram = buildDiagram(diagramStand(), ZD00, new Set([key(['ZD00', '024', 'ZD99'])]))

    const copy = nodeAt(diagram, 'ZD00', '024')
    expect(copy.flags).toMatchObject({ calling: true, missing: true, expandable: false, expanded: false })
    expect(copy.expansionKey).toBeUndefined()
  })

  it('marks a call of a schema already on the Aufrufpfad as recursive and not expandable, over several levels', () => {
    const stand = load('diagram-recursion.fixed.txt')
    const root: DiagramRoot = { kind: 'schema', name: 'ZDR0' }
    const toZdr1 = key(['ZDR0', '002', 'ZDR1'])
    const toZdr2 = key(['ZDR0', '002', 'ZDR1'], ['ZDR1', '001', 'ZDR2'])
    const back = key(['ZDR0', '002', 'ZDR1'], ['ZDR1', '001', 'ZDR2'], ['ZDR2', '002', 'ZDR1'])

    const diagram = buildDiagram(stand, root, new Set([toZdr1, toZdr2, back]))

    expect(flowOrder(diagram)).toEqual(['ZDR0 001', 'ZDR0 002', 'ZDR1 001', 'ZDR2 001', 'ZDR2 002', 'ZDR0 003'])
    expect(nodeAt(diagram, 'ZDR1', '001').flags).toMatchObject({ expandable: true, expanded: true, recursive: false })
    const recursive = nodeAt(diagram, 'ZDR2', '002')
    expect(recursive.flags).toMatchObject({ calling: true, recursive: true, expandable: false, expanded: false })
    expect(recursive.expansionKey).toBeUndefined()

    // The root itself is on the Aufrufpfad: ZDR2 as root, its call of ZDR1 is fine, ZDR1 calling ZDR2 is recursive.
    const fromZdr2 = buildDiagram(stand, { kind: 'schema', name: 'ZDR2' }, new Set([key(['ZDR2', '002', 'ZDR1'])]))
    expect(nodeAt(fromZdr2, 'ZDR2', '002').flags.expanded).toBe(true)
    expect(nodeAt(fromZdr2, 'ZDR1', '001').flags).toMatchObject({ recursive: true, expandable: false })
  })

  it('moves nothing above the expanded node: the node keeps its position, only what lies below moves', () => {
    const stand = diagramStand()
    const before = buildDiagram(stand, ZD00)
    const after = buildDiagram(stand, ZD00, new Set([key(['ZD00', '014', 'ZD10'])]))

    const expanded = nodeAt(after, 'ZD00', '014')
    for (const node of before.nodes) {
      const same = after.nodes.find((n) => n.id === node.id)!
      if (node.y <= expanded.y) expect({ id: same.id, x: same.x, y: same.y }).toEqual({ id: node.id, x: node.x, y: node.y })
    }
    const below = nodeAt(after, 'ZD00', '016')
    expect(below.y).toBeGreaterThan(nodeAt(before, 'ZD00', '016').y)
    expect(after.height).toBeGreaterThan(before.height)
  })

  it('ignores keys of the Klappzustand whose Aufrufpfad does not exist', () => {
    const stand = diagramStand()
    const plain = buildDiagram(stand, ZD00)

    const unknown = buildDiagram(
      stand,
      ZD00,
      new Set([
        key(['ZD00', '007', 'ZD10']),
        key(['ZD00', '005', 'ZD20']),
        key(['ZD10', '003', 'ZD10']),
        key(['ZD00', '014', 'ZD10'], ['ZD10', '002', 'ZD20']),
        'nonsense',
      ]),
    )
    expect(unknown).toEqual(plain)
    // A nested key without its parent expanded shows nothing either.
    const recursion = load('diagram-recursion.fixed.txt')
    const root: DiagramRoot = { kind: 'schema', name: 'ZDR0' }
    const nestedOnly = buildDiagram(recursion, root, new Set([key(['ZDR0', '002', 'ZDR1'], ['ZDR1', '001', 'ZDR2'])]))
    expect(nestedOnly).toEqual(buildDiagram(recursion, root))
  })

  it('is deterministic with expanded groups', () => {
    const expanded = new Set([key(['ZD00', '005', 'ZD10']), key(['ZD00', '014', 'ZD10']), key(['ZD00', '023', 'ZD20'])])
    expect(buildDiagram(diagramStand(), ZD00, expanded)).toEqual(buildDiagram(diagramStand(), ZD00, new Set(expanded)))
  })
})

describe('buildDiagram: Klappzustand nach dem Hinzuladen eines Exports', () => {
  const zd10 = key(['ZD00', '005', 'ZD10'])
  const zd99 = key(['ZD00', '024', 'ZD99'])

  it('keeps expanded occurrences expanded after addExport and makes a previously missing Unterschema expandable', () => {
    const before = diagramStand()
    const klappzustand = new Set([zd10, zd99])
    const beforeDiagram = buildDiagram(before, ZD00, klappzustand)
    expect(nodeAt(beforeDiagram, 'ZD00', '005').flags.expanded).toBe(true)
    // ZD99 is missing: warning state, nothing to expand, its key is ignored.
    const missingCall = nodeAt(beforeDiagram, 'ZD00', '024')
    expect(missingCall.flags).toMatchObject({ missing: true, expandable: false })
    expect(missingCall.expansionKey).toBeUndefined()

    const after = accepted(addExport(before, fixture('diagram-reload.fixed.txt'))).stand

    // Only ZD10 expanded: the delivered ZD99 is now expandable at the call, but collapsed.
    const onlyZd10 = buildDiagram(after, ZD00, new Set([zd10]))
    const nowExpandable = nodeAt(onlyZd10, 'ZD00', '024')
    expect(nowExpandable.flags).toMatchObject({ missing: false, calling: true, expandable: true, expanded: false })
    expect(nowExpandable.expansionKey).toBe(zd99)
    expect(nodesAt(onlyZd10, 'ZD99', '001')).toHaveLength(0)
    // The occurrence expanded before adding the export is still expanded.
    expect(nodeAt(onlyZd10, 'ZD00', '005').flags.expanded).toBe(true)
    expect(nodesAt(onlyZd10, 'ZD10', '002')).toHaveLength(1)

    // The same Aufrufpfad addresses the delivered Unterschema: expanded, its lines follow the call.
    const afterDiagram = buildDiagram(after, ZD00, klappzustand)
    const call = nodeAt(afterDiagram, 'ZD00', '024')
    expect(call.flags).toMatchObject({ missing: false, expanded: true })
    const order = flowOrder(afterDiagram)
    const at = order.indexOf('ZD00 024')
    expect(order.slice(at, at + 4)).toEqual(['ZD00 024', 'ZD99 001', 'ZD99 002', 'ZD00 025'])
    for (const lineNo of ['001', '002']) {
      const child = nodeAt(afterDiagram, 'ZD99', lineNo)
      expect(child.x).toBeGreaterThan(call.x)
      expect(child.y).toBeGreaterThan(call.y)
    }
  })

  it('ignores kept keys whose Aufrufpfad does not exist in the new Stand', () => {
    const after = load('diagram.fixed.txt', 'diagram-reload.fixed.txt')
    const stale = new Set([zd10, key(['ZD00', '024', 'ZD10']), key(['ZD99', '001', 'ZD10'])])
    expect(buildDiagram(after, ZD00, stale)).toEqual(buildDiagram(after, ZD00, new Set([zd10])))
  })
})
