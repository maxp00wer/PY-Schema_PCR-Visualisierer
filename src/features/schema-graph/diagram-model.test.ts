import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type AddExportResult } from '@/parser'
import { fixture } from '@/test/fixture'
import { buildDiagram, type Diagram, type DiagramNode } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = (...names: string[]): Stand =>
  names.reduce((stand, name) => accepted(addExport(stand, fixture(name))).stand, emptyStand())

const diagramStand = () => load('diagram.fixed.txt')

/** Line numbers of a node (one for a process node, several for a comment node). */
const lineNos = (node: DiagramNode) => node.lines.map((l) => l.lineNo)
const lineNodes = (diagram: Diagram) => diagram.nodes.filter((n) => n.kind !== 'schema')

describe('diagram.fixed.txt', () => {
  it('is read by the unchanged import without unexpected diagnoses', () => {
    const stand = diagramStand()

    expect(stand.mainSchemas).toEqual(['ZD00'])
    expect([...stand.schemas.keys()]).toEqual(['ZD00', 'ZD10', 'ZD20', 'ZD50'])
    expect([...stand.pcrs.keys()]).toEqual(['ZDP5', 'ZDP1', 'ZDP2', 'ZDP3', 'ZDP4', 'ZDP6', 'ZDPA', 'ZDPB', 'ZDP7', 'ZDP8'])
    expect(stand.missing.map((m) => `${m.kind}:${m.name}`)).toEqual(['schema:ZD99', 'pcr:ZDP9'])
    expect(stand.pcrs.get('ZDP2')!.branches).toHaveLength(2)
    // Only the deliberately broken brackets of ZD50 and the missing objects are diagnosed.
    expect(stand.diagnoses.map((d) => d.kind).sort()).toEqual([
      'missing-object',
      'missing-object',
      'unclosed-bracket',
      'unclosed-bracket',
    ])
  })
})

describe('buildDiagram: schema as Diagrammwurzel', () => {
  it('starts with the root node (main schema) followed by one process node per schema line in execution order', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })

    const root = diagram.nodes[0]
    expect(root.kind).toBe('schema')
    expect(root.schema).toBe('ZD00')
    expect(root.flags.main).toBe(true)

    const process = lineNodes(diagram).filter((n) => n.kind === 'process')
    expect(process.map((n) => n.lines[0].lineNo)).toEqual([
      '004', '005', '006', '007', '008', '009', '011', '012', '013', '014', '015', '016', '017', '018', '019',
      '020', '021', '023', '024', '025', '027', '028',
    ])
    expect(process.every((n) => n.lines.length === 1 && n.schema === 'ZD00')).toBe(true)
  })

  it('merges consecutive COM/** lines into one comment node, single comment lines stay a node of their own', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })

    const comments = lineNodes(diagram).filter((n) => n.kind === 'comment')
    expect(comments.map(lineNos)).toEqual([['001', '002', '003'], ['026']])
    expect(lineNodes(diagram).map((n) => lineNos(n)[0]).slice(0, 2)).toEqual(['001', '004'])
  })

  it('leaves out empty schema lines (they stay in the schema itself)', () => {
    const stand = diagramStand()
    const diagram = buildDiagram(stand, { kind: 'schema', name: 'ZD00' })

    const shown = lineNodes(diagram).flatMap(lineNos)
    expect(shown).not.toContain('010')
    expect(shown).not.toContain('022')
    expect(stand.schemas.get('ZD00')!.lines.map((l) => l.lineNo)).toContain('010')
  })

  it('marks the root of a main schema as main and of a sub-schema as not main', () => {
    const stand = diagramStand()

    expect(buildDiagram(stand, { kind: 'schema', name: 'ZD00' }).nodes[0].flags.main).toBe(true)
    const sub = buildDiagram(stand, { kind: 'schema', name: 'ZD10' })
    expect(sub.nodes[0]).toMatchObject({ kind: 'schema', schema: 'ZD10', flags: { main: false } })
    expect(lineNodes(sub).map(lineNos)).toEqual([['001'], ['002'], ['003']])
  })

  it('flags calling, deactivated and missing lines from the calls in the Stand', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })
    const node = (lineNo: string) => lineNodes(diagram).find((n) => n.lines[0].lineNo === lineNo)!

    expect(node('005').flags).toMatchObject({ calling: true, deactivated: false, missing: false })
    expect(node('005').calls.map((c) => c.to)).toEqual([{ kind: 'schema', name: 'ZD10' }])
    expect(node('020').calls.map((c) => c.to.name)).toEqual(['ZDPA', 'ZDPB'])
    expect(node('007').flags).toMatchObject({ calling: false })
    expect(node('023').flags).toMatchObject({ calling: true, deactivated: true })
    expect(node('027').flags).toMatchObject({ calling: false, deactivated: true })
    expect(node('024').flags).toMatchObject({ calling: true, missing: true })
    expect(node('025').flags).toMatchObject({ calling: true, missing: true })
  })

  it('lays the nodes out top to bottom with a fixed width and joins consecutive nodes with flow edges', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })

    const widths = new Set(diagram.nodes.map((n) => n.width))
    expect(widths.size).toBe(1)
    expect(diagram.nodes.every((n) => n.x === diagram.nodes[0].x)).toBe(true)
    for (let i = 1; i < diagram.nodes.length; i++) {
      const above = diagram.nodes[i - 1]
      expect(diagram.nodes[i].y).toBeGreaterThanOrEqual(above.y + above.height)
    }
    // A comment node of three lines is taller than a process node.
    const comment = diagram.nodes.find((n) => n.kind === 'comment')!
    const process = diagram.nodes.find((n) => n.kind === 'process')!
    expect(comment.height).toBeGreaterThan(process.height)

    expect(diagram.edges).toHaveLength(diagram.nodes.length - 1)
    diagram.edges.forEach((edge, i) => {
      expect(edge.source).toBe(diagram.nodes[i].id)
      expect(edge.target).toBe(diagram.nodes[i + 1].id)
    })
    expect(new Set(diagram.nodes.map((n) => n.id)).size).toBe(diagram.nodes.length)
    const last = diagram.nodes.at(-1)!
    expect(diagram.height).toBe(last.y + last.height)
  })

  it('is deterministic: equal input gives equal ids and positions', () => {
    const a = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })
    const b = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })

    expect(b).toEqual(a)
  })

  it('gives an empty diagram for an unknown root', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD99' })

    expect(diagram.nodes).toEqual([])
    expect(diagram.edges).toEqual([])
  })
})

describe('buildDiagram: PCR as Diagrammwurzel', () => {
  it('shows the PCR as root node with its number of ESG branches', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'pcr', name: 'ZDP2' })

    expect(diagram.nodes[0]).toMatchObject({ kind: 'pcr', pcr: 'ZDP2', flags: { branchCount: 2 } })
  })
})
