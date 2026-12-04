import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type AddExportResult } from '@/parser'
import { fixture } from '@/test/fixture'
import { toFlowEdges, toFlowNodes } from './flow-nodes'
import { buildDiagram, callPathKey, type DiagramRoot } from './index'

/**
 * Hand-over of the Diagramm-Modell to React Flow. Leistungsgrenze (US 68): React Flow only
 * re-processes elements whose object changed, and only measures nodes in the DOM whose size and
 * handles it does not know. So unchanged elements keep their object across a Klappzustand
 * change, and every node carries its size and handles.
 */
function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = (name: string): Stand => accepted(addExport(emptyStand(), fixture(name))).stand
const ZD00: DiagramRoot = { kind: 'schema', name: 'ZD00' }
const ZD10_AT_005 = callPathKey([
  { from: { kind: 'schema-line', schema: 'ZD00', lineNo: '005' }, to: { kind: 'schema', name: 'ZD10' } },
])

describe('toFlowNodes / toFlowEdges: unchanged elements are reused', () => {
  const stand = load('diagram.fixed.txt')
  const collapsed = buildDiagram(stand, ZD00)
  const expanded = buildDiagram(stand, ZD00, new Set([ZD10_AT_005]))

  it('keeps the objects of nodes and Rahmen above an expanded node, and replaces those that moved or changed', () => {
    const before = toFlowNodes(stand, collapsed)
    const after = toFlowNodes(stand, expanded, before)
    const byId = new Map(before.map((n) => [n.id, n]))

    const copy = expanded.nodes.find((n) => n.schema === 'ZD00' && n.lines[0]?.lineNo === '005')!
    const above = after.filter((n) => n.position.y + (n.height ?? 0) <= copy.y)
    expect(above.length).toBeGreaterThan(1)
    for (const node of above) expect(node).toBe(byId.get(node.id))

    // The expanded node itself changes (Aufklapp-Pfeil), everything below has moved.
    expect(after.find((n) => n.id === copy.id)).not.toBe(byId.get(copy.id))
    const below = after.filter((n) => byId.has(n.id) && n.position.y > copy.y + copy.height)
    expect(below.length).toBeGreaterThan(0)
    for (const node of below) expect(node).not.toBe(byId.get(node.id))
  })

  it('reuses everything when nothing changed, and yields the same as a fresh hand-over', () => {
    const before = toFlowNodes(stand, expanded)
    const again = toFlowNodes(stand, buildDiagram(stand, ZD00, new Set([ZD10_AT_005])), before)
    again.forEach((node, i) => expect(node).toBe(before[i]))

    const fresh = toFlowNodes(stand, collapsed)
    expect(toFlowNodes(stand, collapsed, before)).toEqual(fresh)
  })

  it('keeps the objects of unchanged edges', () => {
    const before = toFlowEdges(collapsed)
    const after = toFlowEdges(expanded, before)
    const byId = new Map(before.map((e) => [e.id, e]))
    // Edges into the expanded line and above it are unchanged.
    const copy = expanded.nodes.find((n) => n.schema === 'ZD00' && n.lines[0]?.lineNo === '005')!
    const y = new Map(expanded.nodes.map((n) => [n.id, n.y]))
    const above = after.filter((e) => byId.has(e.id) && y.get(e.target)! <= copy.y)
    expect(above.length).toBeGreaterThan(1)
    for (const edge of above) expect(edge).toBe(byId.get(edge.id))
    expect(toFlowEdges(expanded, before)).toEqual(toFlowEdges(expanded))
  })
})

describe('toFlowNodes: size and handles are known without measuring the DOM', () => {
  const stand = load('diagram.fixed.txt')
  const diagram = buildDiagram(stand, ZD00)
  const nodes = toFlowNodes(stand, diagram)

  it('gives every node and Rahmen its measured size', () => {
    for (const node of nodes) expect(node.measured).toEqual({ width: node.width, height: node.height })
  })

  it('attaches edges at the top and bottom centre, the Nein-Pfad of a Gabelung on the right', () => {
    const decision = nodes.find((n) => n.type === 'decision')!
    const { width = 0, height = 0 } = decision
    const at = (type: 'source' | 'target', id?: string) =>
      decision.handles!.filter((h) => h.type === type && (h.id ?? undefined) === id)
    expect(at('target')).toEqual([expect.objectContaining({ position: 'top', x: width / 2 - 2.5, y: -2.5 })])
    // The first source handle is the default one (flow and Ja-Pfad).
    expect(decision.handles!.find((h) => h.type === 'source')).toMatchObject({ position: 'bottom', x: width / 2 - 2.5, y: height - 2.5 })
    expect(at('source', 'no')).toEqual([expect.objectContaining({ position: 'right', x: width - 2.5, y: height / 2 - 2.5 })])

    const merge = nodes.find((n) => n.type === 'merge')!
    expect(merge.handles!.filter((h) => h.type === 'target').map((h) => h.id ?? undefined)).toEqual([undefined, 'no'])

    const frame = nodes.find((n) => n.type === 'frame')!
    expect(frame.handles).toEqual([])
  })
})
