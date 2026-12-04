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
    // Bracket lines (BLOCK, IF/ELSE/ENDIF, LPBEG/LPEND) are no process nodes.
    expect(process.map((n) => n.lines[0].lineNo)).toEqual([
      '005', '007', '012', '014', '017', '020', '023', '024', '025', '027', '028',
    ])
    expect(process.every((n) => n.lines.length === 1 && n.schema === 'ZD00')).toBe(true)
  })

  it('merges consecutive COM/** lines into one comment node, single comment lines stay a node of their own', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })

    const comments = lineNodes(diagram).filter((n) => n.kind === 'comment')
    expect(comments.map(lineNos)).toEqual([['001', '002', '003'], ['026']])
    expect(lineNodes(diagram).map((n) => lineNos(n)[0]).slice(0, 2)).toEqual(['001', '005'])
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
    // ZD10 has no Klammern: one straight column.
    const diagram = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD10' })

    const widths = new Set(diagram.nodes.map((n) => n.width))
    expect(widths.size).toBe(1)
    expect(diagram.nodes.every((n) => n.x === diagram.nodes[0].x)).toBe(true)
    for (let i = 1; i < diagram.nodes.length; i++) {
      const above = diagram.nodes[i - 1]
      expect(diagram.nodes[i].y).toBeGreaterThanOrEqual(above.y + above.height)
    }
    // A comment node of three lines (ZD00 001–003) is taller than a process node.
    const zd00 = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })
    const comment = zd00.nodes.find((n) => n.kind === 'comment')!
    const process = zd00.nodes.find((n) => n.kind === 'process')!
    expect(comment.lines).toHaveLength(3)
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

const nodeAt = (diagram: Diagram, lineNo: string) =>
  diagram.nodes.find((n) => n.kind !== 'schema' && n.lines[0].lineNo === lineNo)!
const frameAt = (diagram: Diagram, lineNo: string) => diagram.frames.find((f) => f.lines[0].lineNo === lineNo)!
const edgeBetween = (diagram: Diagram, source: DiagramNode, target: DiagramNode) =>
  diagram.edges.find((e) => e.source === source.id && e.target === target.id)
/** The element lies completely inside the rectangle. */
const inside = (
  el: { x: number; y: number; width: number; height: number },
  r: { x: number; y: number; width: number; height: number },
) => el.x >= r.x && el.y >= r.y && el.x + el.width <= r.x + r.width && el.y + el.height <= r.y + r.height

/** A synthetic one-schema export (unconverted print image, columns as in docs/rpdasc00-format.md). */
function schemaExport(schema: string, lines: readonly [fn: string, par1: string, text: string][]): Stand {
  const body = lines.map(
    ([fn, par1, text], i) =>
      `${schema} ${String(i + 1).padStart(3, '0')} ${fn.padEnd(5)} ${par1.padEnd(4)}${''.padEnd(21)}${text}`.trimEnd(),
  )
  const text = [
    '01.12.2026   Schemen und Rechenregeln drucken                                   1',
    '-'.repeat(80),
    '',
    ...body,
    '',
    '-'.repeat(80),
    '',
  ].join('\n')
  return accepted(addExport(emptyStand(), { name: `${schema}.txt`, bytes: new TextEncoder().encode(text) })).stand
}

describe('buildDiagram: Klammern', () => {
  const zd00 = () => buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD00' })

  it('turns BLOCK BEG/END into a titled Rahmen around exactly its lines, nested Rahmen indented', () => {
    const diagram = zd00()

    const outer = frameAt(diagram, '004')
    const inner = frameAt(diagram, '006')
    expect(outer).toMatchObject({ kind: 'block', flags: { unclosed: false } })
    expect(outer.lines.map((l) => l.lineNo)).toEqual(['004', '009'])
    expect(outer.lines[0].text).toBe('Vorbereitung')
    expect(inner.lines.map((l) => l.lineNo)).toEqual(['006', '008'])
    expect(diagram.frames.indexOf(outer)).toBeLessThan(diagram.frames.indexOf(inner))

    // BEG/END are no nodes of their own.
    const shown = lineNodes(diagram).flatMap(lineNos)
    for (const lineNo of ['004', '006', '008', '009']) expect(shown).not.toContain(lineNo)

    // Exactly its lines: 005 and 007 inside the outer Rahmen, only 007 inside the inner one, neighbours outside.
    expect(inside(nodeAt(diagram, '005'), outer)).toBe(true)
    expect(inside(nodeAt(diagram, '007'), outer)).toBe(true)
    expect(inside(inner, outer)).toBe(true)
    expect(inside(nodeAt(diagram, '007'), inner)).toBe(true)
    expect(inside(nodeAt(diagram, '005'), inner)).toBe(false)
    expect(inside(nodeAt(diagram, '001'), outer)).toBe(false)
    expect(inside(nodeAt(diagram, '012'), outer)).toBe(false)

    // Indented: inner Rahmen right of the outer one, each level's nodes further right.
    expect(inner.x).toBeGreaterThan(outer.x)
    expect(nodeAt(diagram, '005').x).toBeGreaterThan(outer.x)
    expect(nodeAt(diagram, '007').x).toBeGreaterThan(nodeAt(diagram, '005').x)
    // The flow runs through the Rahmen: 001 → 005 → 007 → 011.
    expect(edgeBetween(diagram, nodeAt(diagram, '001'), nodeAt(diagram, '005'))).toBeDefined()
    expect(edgeBetween(diagram, nodeAt(diagram, '005'), nodeAt(diagram, '007'))).toBeDefined()
    expect(edgeBetween(diagram, nodeAt(diagram, '007'), nodeAt(diagram, '011'))).toBeDefined()
  })

  it('turns IF/ELSE/ENDIF into a decision node, yes and no path side by side and a merge node', () => {
    const diagram = zd00()

    const decision = nodeAt(diagram, '011')
    expect(decision).toMatchObject({ kind: 'decision', flags: { unclosed: false } })
    expect(decision.lines.map((l) => l.lineNo)).toEqual(['011'])
    expect(decision.lines[0].par1).toBe('ZDP1')
    const merge = nodeAt(diagram, '015')
    expect(merge.kind).toBe('merge')
    expect(merge.lines[0].text).toBe('Ende Bedingung')
    // ELSE is no node; its text labels the no path.
    expect(lineNodes(diagram).flatMap(lineNos)).not.toContain('013')

    const yes = nodeAt(diagram, '012')
    const no = nodeAt(diagram, '014')
    expect(edgeBetween(diagram, decision, yes)).toMatchObject({ kind: 'yes' })
    const noEdge = edgeBetween(diagram, decision, no)!
    expect(noEdge.kind).toBe('no')
    expect(noEdge.line?.text).toBe('Sonst-Zweig')
    // Side by side: same top, no path right of the yes path, both between decision and merge.
    expect(no.y).toBe(yes.y)
    expect(no.x).toBeGreaterThanOrEqual(yes.x + yes.width)
    expect(yes.y).toBeGreaterThan(decision.y + decision.height)
    expect(merge.y).toBeGreaterThan(yes.y + yes.height)
    expect(edgeBetween(diagram, yes, merge)).toMatchObject({ kind: 'flow' })
    expect(edgeBetween(diagram, no, merge)).toMatchObject({ kind: 'flow' })
    expect(edgeBetween(diagram, merge, nodeAt(diagram, '016'))).toMatchObject({ kind: 'flow' })
  })

  it('gives an IF without ELSE an empty no path straight to the merge node', () => {
    const diagram = zd00()

    const decision = nodeAt(diagram, '016')
    const merge = nodeAt(diagram, '018')
    expect(decision.kind).toBe('decision')
    expect(merge.kind).toBe('merge')
    expect(edgeBetween(diagram, decision, nodeAt(diagram, '017'))).toMatchObject({ kind: 'yes' })
    const noEdge = edgeBetween(diagram, decision, merge)!
    expect(noEdge.kind).toBe('no')
    expect(noEdge.line).toBeUndefined()
    expect(edgeBetween(diagram, nodeAt(diagram, '017'), merge)).toMatchObject({ kind: 'flow' })
  })

  it('turns LPBEG/LPEND into a Rahmen „Schleife“ with a back edge', () => {
    const diagram = zd00()

    const loop = frameAt(diagram, '019')
    expect(loop).toMatchObject({ kind: 'loop', flags: { unclosed: false } })
    expect(loop.lines.map((l) => l.lineNo)).toEqual(['019', '021'])
    expect(loop.lines[0]).toMatchObject({ par1: 'IT', text: 'Schleife ueber Zeitraeume' })
    const body = nodeAt(diagram, '020')
    expect(inside(body, loop)).toBe(true)
    expect(body.x).toBeGreaterThan(loop.x)
    const shown = lineNodes(diagram).flatMap(lineNos)
    expect(shown).not.toContain('019')
    expect(shown).not.toContain('021')
    expect(diagram.edges.filter((e) => e.kind === 'loop')).toEqual([
      expect.objectContaining({ source: body.id, target: body.id }),
    ])
    expect(edgeBetween(diagram, nodeAt(diagram, '018'), body)).toMatchObject({ kind: 'flow' })
    expect(edgeBetween(diagram, body, nodeAt(diagram, '023'))).toMatchObject({ kind: 'flow' })
  })

  it('lets a Klammer that is not closed reach to the end of the schema; an IF without ENDIF has no merge node', () => {
    const diagram = buildDiagram(diagramStand(), { kind: 'schema', name: 'ZD50' })

    const block = frameAt(diagram, '001')
    expect(block).toMatchObject({ kind: 'block', flags: { unclosed: true } })
    expect(block.lines.map((l) => l.lineNo)).toEqual(['001'])
    const decision = nodeAt(diagram, '002')
    expect(decision).toMatchObject({ kind: 'decision', flags: { unclosed: true } })
    expect(inside(decision, block)).toBe(true)

    const yes = nodeAt(diagram, '003')
    const no = nodeAt(diagram, '005')
    expect(inside(yes, block)).toBe(true)
    expect(inside(no, block)).toBe(true)
    expect(edgeBetween(diagram, decision, yes)).toMatchObject({ kind: 'yes' })
    expect(edgeBetween(diagram, decision, no)).toMatchObject({ kind: 'no' })
    expect(no.y).toBe(yes.y)
    expect(no.x).toBeGreaterThanOrEqual(yes.x + yes.width)
    // Both paths run separately to the end of the schema: no merge node, nothing joins them.
    expect(diagram.nodes.filter((n) => n.kind === 'merge')).toEqual([])
    expect(diagram.edges.filter((e) => e.source === yes.id || e.source === no.id)).toEqual([])
  })

  it('nests Rahmen, Schleifen and Gabelungen to any depth, each level indented or side by side', () => {
    const stand = schemaExport('ZN00', [
      ['BLOCK', 'BEG', 'Aussen'], // 001
      ['LPBEG', 'IT', 'Schleife'], // 002
      ['IF', 'ZX01', 'Bedingung'], // 003
      ['BLOCK', 'BEG', 'Innen'], // 004
      ['WPBP', '', 'Ja tief'], // 005
      ['BLOCK', 'END', ''], // 006
      ['ELSE', '', ''], // 007
      ['WPBP', '', 'Nein'], // 008
      ['ENDIF', '', ''], // 009
      ['LPEND', '', ''], // 010
      ['BLOCK', 'END', ''], // 011
      ['WPBP', '', 'Danach'], // 012
    ])
    const diagram = buildDiagram(stand, { kind: 'schema', name: 'ZN00' })

    const outer = frameAt(diagram, '001')
    const loop = frameAt(diagram, '002')
    const inner = frameAt(diagram, '004')
    expect(diagram.frames.map((f) => f.kind)).toEqual(['block', 'loop', 'block'])
    expect(inside(loop, outer)).toBe(true)
    expect(inside(inner, loop)).toBe(true)
    expect(loop.x).toBeGreaterThan(outer.x)
    expect(inner.x).toBeGreaterThan(loop.x)

    const decision = nodeAt(diagram, '003')
    const deep = nodeAt(diagram, '005')
    const no = nodeAt(diagram, '008')
    expect(inside(decision, loop)).toBe(true)
    expect(inside(deep, inner)).toBe(true)
    expect(deep.x).toBeGreaterThan(decision.x)
    expect(no.x).toBeGreaterThanOrEqual(inner.x + inner.width)
    expect(inside(no, inner)).toBe(false)
    expect(inside(no, loop)).toBe(true)
    // The merge node closes the loop body; after the outer Rahmen the flow goes on below it.
    const merge = nodeAt(diagram, '009')
    expect(diagram.edges.filter((e) => e.kind === 'loop')).toEqual([
      expect.objectContaining({ source: merge.id, target: decision.id }),
    ])
    const after = nodeAt(diagram, '012')
    expect(after.y).toBeGreaterThanOrEqual(outer.y + outer.height)
    expect(edgeBetween(diagram, merge, after)).toMatchObject({ kind: 'flow' })
  })

  it('is deterministic with Klammern, keeps ids unique and its size covers every element', () => {
    const a = zd00()
    const b = zd00()

    expect(b).toEqual(a)
    const ids = [...a.nodes.map((n) => n.id), ...a.frames.map((f) => f.id)]
    expect(new Set(ids).size).toBe(ids.length)
    const all = [...a.nodes, ...a.frames]
    expect(a.height).toBe(Math.max(...all.map((e) => e.y + e.height)))
    expect(a.width).toBe(Math.max(...all.map((e) => e.x + e.width)))
  })
})
