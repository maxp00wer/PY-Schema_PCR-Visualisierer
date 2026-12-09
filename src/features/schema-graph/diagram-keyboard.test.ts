import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport, type AddExportResult } from '@/parser'
import { fixture } from '@/test/fixture'
import {
  buildDiagram,
  collapseAllBelow,
  expandOneLevel,
  firstChildNode,
  nextNode,
  rootLineNode,
  parentNode,
  previousNode,
  type Diagram,
  type DiagramNode,
  type DiagramRoot,
} from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const diagramStand = (): Stand => accepted(addExport(emptyStand(), fixture('diagram.fixed.txt'))).stand
const ZD00: DiagramRoot = { kind: 'schema', name: 'ZD00' }

/** Short name of a node: the root schema, `schema lineNo` of a line, or the PCR. */
const nameOf = (node: DiagramNode | undefined) => {
  if (!node) return undefined
  if (node.kind === 'schema') return node.schema
  if (node.kind === 'pcr') return node.pcr
  return `${node.schema} ${node.lines[0].lineNo}`
}

const find = (diagram: Diagram, name: string): DiagramNode => {
  const found = diagram.nodes.filter((n) => nameOf(n) === name)
  expect(found).toHaveLength(1)
  return found[0]
}

/** Builds the diagram with the occurrences expanded that the named nodes expand, one after the other. */
function expandAll(stand: Stand, root: DiagramRoot, ...names: string[]): Diagram {
  let expanded = new Set<string>()
  for (const name of names) {
    const key = find(buildDiagram(stand, root, expanded), name).expansionKey
    if (!key) throw new Error(`${name} is not expandable`)
    expanded = new Set([...expanded, key])
  }
  return buildDiagram(stand, root, expanded)
}

/** Walks the diagram with `step` from `start` and names the nodes passed. */
function walk(diagram: Diagram, start: string, step: typeof nextNode, count: number) {
  const names: (string | undefined)[] = []
  let at: DiagramNode | undefined = find(diagram, start)
  for (let i = 0; i < count && at; i++) {
    at = step(diagram, at.id)
    names.push(nameOf(at))
  }
  return names
}

describe('Tastaturreihenfolge: vorheriger und nächster sichtbarer Knoten', () => {
  it('runs in flow order through comments, Rahmen and both paths of a Gabelung up to the Zusammenführung', () => {
    const diagram = buildDiagram(diagramStand(), ZD00)
    expect(walk(diagram, 'ZD00', nextNode, 4)).toEqual(['ZD00 001', 'ZD00 005', 'ZD00 007', 'ZD00 011'])
    expect(walk(diagram, 'ZD00 011', nextNode, 3)).toEqual(['ZD00 012', 'ZD00 014', 'ZD00 015'])
    expect(walk(diagram, 'ZD00 015', previousNode, 4)).toEqual(['ZD00 014', 'ZD00 012', 'ZD00 011', 'ZD00 007'])
  })

  it('stops at the first and the last node', () => {
    const diagram = buildDiagram(diagramStand(), ZD00)
    expect(previousNode(diagram, diagram.nodes[0].id)).toBeUndefined()
    expect(nextNode(diagram, diagram.nodes.at(-1)!.id)).toBeUndefined()
    expect(nextNode(diagram, 'unknown')).toBeUndefined()
  })

  it('runs into expanded groups and out of them again', () => {
    const diagram = expandAll(diagramStand(), ZD00, 'ZD00 005', 'ZD00 012', 'ZDP3')
    expect(walk(diagram, 'ZD00 005', nextNode, 4)).toEqual(['ZD10 001', 'ZD10 002', 'ZD10 003', 'ZD00 007'])
    expect(walk(diagram, 'ZD00 012', nextNode, 4)).toEqual(['ZDP3', 'ZDP4', 'ZD00 014', 'ZD00 015'])
    expect(walk(diagram, 'ZD00 014', previousNode, 3)).toEqual(['ZDP4', 'ZDP3', 'ZD00 012'])
  })
})

describe('Tastaturreihenfolge: aufrufender Knoten und erstes Kind', () => {
  const parentOf = (diagram: Diagram, name: string) => nameOf(parentNode(diagram, find(diagram, name).id))
  const firstChildOf = (diagram: Diagram, name: string) => nameOf(firstChildNode(diagram, find(diagram, name).id))

  it('leads from the lines of an expanded Unterschema to the calling line and back to its first line', () => {
    const diagram = expandAll(diagramStand(), ZD00, 'ZD00 005')
    expect(parentOf(diagram, 'ZD10 001')).toBe('ZD00 005')
    expect(parentOf(diagram, 'ZD10 003')).toBe('ZD00 005')
    expect(firstChildOf(diagram, 'ZD00 005')).toBe('ZD10 001')
  })

  it('gives lines of the root schema, the root itself and collapsed or not calling nodes no parent or child', () => {
    const diagram = expandAll(diagramStand(), ZD00, 'ZD00 005')
    expect(parentOf(diagram, 'ZD00')).toBeUndefined()
    expect(parentOf(diagram, 'ZD00 005')).toBeUndefined()
    // Lines in a Gabelung or a Rahmen belong to the schema, not to the decision or the Rahmen.
    expect(parentOf(diagram, 'ZD00 012')).toBeUndefined()
    expect(firstChildOf(diagram, 'ZD00')).toBeUndefined()
    expect(firstChildOf(diagram, 'ZD00 011')).toBeUndefined()
    expect(firstChildOf(diagram, 'ZD00 014')).toBeUndefined()
    expect(firstChildOf(diagram, 'ZD10 002')).toBeUndefined()
  })

  it('leads through PCR chains, from the PCRs of a line with several PCR calls and in a PCR-Aufrufbaum', () => {
    const stand = diagramStand()
    const chain = expandAll(stand, ZD00, 'ZD00 012', 'ZDP3')
    expect(parentOf(chain, 'ZDP4')).toBe('ZDP3')
    expect(parentOf(chain, 'ZDP3')).toBe('ZD00 012')
    expect(firstChildOf(chain, 'ZD00 012')).toBe('ZDP3')
    expect(firstChildOf(chain, 'ZDP3')).toBe('ZDP4')

    const several = expandAll(stand, ZD00, 'ZD00 020', 'ZDPB')
    expect(parentOf(several, 'ZDPA')).toBe('ZD00 020')
    expect(parentOf(several, 'ZDPB')).toBe('ZD00 020')
    expect(parentOf(several, 'ZDP7')).toBe('ZDPB')
    expect(firstChildOf(several, 'ZD00 020')).toBe('ZDPA')

    const tree = expandAll(stand, { kind: 'pcr', name: 'ZDP2' }, 'ZDP3')
    expect(parentOf(tree, 'ZDP3')).toBe('ZDP2')
    expect(parentOf(tree, 'ZDP4')).toBe('ZDP3')
    expect(firstChildOf(tree, 'ZDP2')).toBe('ZDP3')
    expect(parentOf(tree, 'ZDP2')).toBeUndefined()
  })
})

describe('„eine Ebene tiefer aufklappen“', () => {
  const opened = (diagram: Diagram) =>
    diagram.nodes.filter((n) => n.flags.expanded).map(nameOf)

  it('expands exactly the direct expandable calls below the node, none deeper', () => {
    const stand = diagramStand()
    const before = expandAll(stand, ZD00, 'ZD00 020')
    const at = find(before, 'ZD00 020')
    const state = new Set(before.nodes.filter((n) => n.flags.expanded).map((n) => n.expansionKey!))

    const after = buildDiagram(stand, ZD00, expandOneLevel(before, state, at.id))
    // ZDPA calls nothing, ZDPB calls ZDP7, which itself stays collapsed.
    expect(opened(after)).toEqual(['ZD00 020', 'ZDPB'])
    expect(find(after, 'ZDP7').flags).toMatchObject({ expandable: true, expanded: false })
  })

  it('opens the direct calls of the root of a PCR-Aufrufbaum and keeps other expanded occurrences', () => {
    const stand = diagramStand()
    const root: DiagramRoot = { kind: 'pcr', name: 'ZDP2' }
    const before = buildDiagram(stand, root)
    const after = buildDiagram(stand, root, expandOneLevel(before, new Set(['other']), before.nodes[0].id))
    expect(opened(after)).toEqual(['ZDP3'])
    expect(expandOneLevel(before, new Set(['other']), before.nodes[0].id).has('other')).toBe(true)

    // ZDP7 → ZDP8 → ZDP7: the Rekursiver Aufruf below ZDP8 is left as it is.
    const loop = expandAll(stand, { kind: 'pcr', name: 'ZDP7' }, 'ZDP8')
    const state = new Set([find(loop, 'ZDP8').expansionKey!])
    expect(expandOneLevel(loop, state, find(loop, 'ZDP8').id)).toEqual(state)
  })

  it('changes nothing at a collapsed node', () => {
    const diagram = buildDiagram(diagramStand(), ZD00)
    const state = new Set<string>()
    expect(expandOneLevel(diagram, state, find(diagram, 'ZD00 005').id)).toEqual(state)
  })
})

describe('„alles darunter zuklappen“', () => {
  it('collapses every occurrence below the node, also those hidden in collapsed groups, and keeps the node open', () => {
    const stand = diagramStand()
    const deep = expandAll(stand, ZD00, 'ZD00 005', 'ZD00 020', 'ZDPB', 'ZDP7')
    const keys = (names: string[]) => names.map((name) => find(deep, name).expansionKey!)
    const zdpb = find(deep, 'ZDPB').expansionKey!
    const zdp7 = find(deep, 'ZDP7').expansionKey!
    // ZDP7 stays in the Klappzustand while ZDPB is collapsed: hidden, but still below the line.
    const state = new Set([...keys(['ZD00 005', 'ZD00 020']), zdp7])

    const after = collapseAllBelow(state, find(deep, 'ZD00 020'))
    expect([...after].sort()).toEqual(keys(['ZD00 005', 'ZD00 020']).sort())
    expect(collapseAllBelow(new Set([...state, zdpb]), find(deep, 'ZDPB'))).toEqual(
      new Set([...keys(['ZD00 005', 'ZD00 020']), zdpb]),
    )
  })

  it('collapses everything in a PCR-Aufrufbaum at its root', () => {
    const stand = diagramStand()
    const root: DiagramRoot = { kind: 'pcr', name: 'ZDP2' }
    const diagram = expandAll(stand, root, 'ZDP3')
    expect(collapseAllBelow(new Set([find(diagram, 'ZDP3').expansionKey!]), diagram.nodes[0])).toEqual(new Set())
  })
})

describe('Markierte Schemazeile: der Knoten einer Zeile der Diagrammwurzel', () => {
  it('finds the node of a line of the root schema, not the same line number in an expanded sub-schema', () => {
    const diagram = expandAll(diagramStand(), ZD00, 'ZD00 005')
    expect(nameOf(rootLineNode(diagram, '002'))).toBe('ZD00 001')
    expect(nameOf(rootLineNode(diagram, '007'))).toBe('ZD00 007')
    expect(nameOf(rootLineNode(diagram, '012'))).toBe('ZD00 012')
  })

  it('finds nothing for an unknown line or in a PCR-Aufrufbaum', () => {
    expect(rootLineNode(buildDiagram(diagramStand(), ZD00), '999')).toBeUndefined()
    expect(rootLineNode(buildDiagram(diagramStand(), { kind: 'pcr', name: 'ZDP2' }), '001')).toBeUndefined()
  })
})
