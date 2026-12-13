import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { buildDiagram, callPathKey, type CallStep, type Diagram, type DiagramRoot } from '@/features/schema-graph'
import { fixture } from '@/test/fixture'
import { changeOf, compareStands, type Comparison } from './compare'
import { changesBelowOf } from './changes-below'
import { diagramMarksOf, namePartner } from './diagram-marks'

function standOf(name: string): Stand {
  const result = addExport(emptyStand(), fixture(name))
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result.stand
}

const pair = (name: 'below' | 'graph'): Comparison =>
  compareStands(standOf(`compare-${name}-base.fixed.txt`), standOf(`compare-${name}-compare.fixed.txt`))

describe('changesBelowOf: „Änderungen darunter“ je Objekt des Vergleichsstands', () => {
  const comparison = pair('below')
  const changes = changesBelowOf(comparison, namePartner(comparison))

  it('finds a change in an Unterschema two COPY levels deep, without making the callers geändert', () => {
    expect(changes.below('schema', 'ZB00')).toBe(true)
    expect(changes.below('schema', 'ZB10')).toBe(true)
    expect(changes.below('schema', 'ZB11')).toBe(false)
    expect(changes.within('schema', 'ZB10')).toBe(true)
    expect(changes.within('schema', 'ZB11')).toBe(true)
    expect(changeOf(comparison, 'compare', 'schema', 'ZB00')).toBe('unchanged')
    expect(changeOf(comparison, 'compare', 'schema', 'ZB10')).toBe('unchanged')
  })

  it('finds a change in a PCR at the end of a PCY-Kette', () => {
    expect(changes.below('pcr', 'ZBP1')).toBe(true)
    expect(changes.below('pcr', 'ZBP2')).toBe(true)
    expect(changes.below('pcr', 'ZBP3')).toBe(false)
    expect(changes.within('pcr', 'ZBP3')).toBe(true)
    expect(changeOf(comparison, 'compare', 'pcr', 'ZBP1')).toBe('unchanged')
  })

  it('counts recursive calls once: a GCY-Selbstaufruf and a cycle over two schemas', () => {
    // ZBP4 has own changes and calls itself: nothing else lies below it.
    expect(changes.below('pcr', 'ZBP4')).toBe(false)
    expect(changes.within('pcr', 'ZBP4')).toBe(true)
    // ZB20 → ZB21 → ZB20: ZB21 lost a line, ZB20 is unchanged.
    expect(changes.below('schema', 'ZB20')).toBe(true)
    expect(changes.below('schema', 'ZB21')).toBe(false)
    expect(changes.within('schema', 'ZB21')).toBe(true)
  })

  it('does not count nicht vergleichbare objects as a change', () => {
    expect(changeOf(comparison, 'compare', 'schema', 'ZB30')).toBe('noncomparable')
    expect(changeOf(comparison, 'compare', 'schema', 'ZB31')).toBe('noncomparable')
    expect(changes.within('schema', 'ZB30')).toBe(false)
    expect(changes.below('schema', 'ZB30')).toBe(false)
  })

  it('counts neue objects and objects that lost lines', () => {
    const graphPair = pair('graph')
    const graph = changesBelowOf(graphPair, namePartner(graphPair))
    expect(graph.within('schema', 'ZG20')).toBe(true)
    expect(graph.within('pcr', 'ZGP3')).toBe(true)
    expect(graph.below('schema', 'ZG00')).toBe(true)
    expect(changes.within('schema', 'ZB21')).toBe(true)
  })

  it('leaves out Nur-Text-Änderungen with „Nur Text ausblenden“', () => {
    expect(changes.within('pcr', 'ZBP6')).toBe(true)
    const hidden = changesBelowOf(comparison, namePartner(comparison), { hideTextOnly: true })
    expect(hidden.within('pcr', 'ZBP6')).toBe(false)
    expect(hidden.within('schema', 'ZB11')).toBe(true)
    expect(hidden.below('schema', 'ZB00')).toBe(true)
  })

  it('compares every object against its wirksamen Partner', () => {
    // Without a partner, the geänderte ZB11 is neither neu nor comparable: nothing below ZB10 differs any more.
    const partnerOf = (kind: 'schema' | 'pcr', name: string) =>
      kind === 'schema' && name === 'ZB11' ? undefined : namePartner(comparison)(kind, name)
    const changed = changesBelowOf(comparison, partnerOf)
    expect(changed.below('schema', 'ZB10')).toBe(false)
    expect(changed.below('pcr', 'ZBP1')).toBe(true)
  })

  it('knows nothing of objects that are not in the Vergleichsstand', () => {
    expect(changes.within('schema', 'NONE')).toBe(false)
    expect(changes.below('pcr', 'NONE')).toBe(false)
  })
})

describe('diagramMarksOf + buildDiagram: „Änderungen darunter“ an zugeklappten Aufrufen', () => {
  const comparison = pair('below')
  const ZB00: DiagramRoot = { kind: 'schema', name: 'ZB00' }
  const step = (schema: string, lineNo: string, kind: 'schema' | 'pcr', name: string): CallStep => ({
    from: { kind: 'schema-line', schema, lineNo },
    to: { kind, name },
  })
  const toZB10 = step('ZB00', '002', 'schema', 'ZB10')
  const toZB11 = step('ZB10', '002', 'schema', 'ZB11')
  const toZB20 = step('ZB00', '005', 'schema', 'ZB20')
  const toZB21 = step('ZB20', '001', 'schema', 'ZB21')
  const diagramOf = (root: DiagramRoot, expanded: readonly CallStep[][] = [], options = {}) =>
    buildDiagram(
      comparison.compare,
      root,
      new Set(expanded.map(callPathKey)),
      diagramMarksOf(comparison, namePartner(comparison), options),
    )
  const below = (diagram: Diagram) =>
    diagram.nodes
      .filter((n) => n.flags.changesBelow)
      .map((n) => (n.kind === 'pcr' ? n.pcr : `${n.schema} ${n.lines[0]?.lineNo}`))

  it('marks zugeklappte Aufrufe of Unterschemen and PCRs with something differing below, not nicht vergleichbare', () => {
    expect(below(diagramOf(ZB00))).toEqual(['ZB00 002', 'ZB00 003', 'ZB00 004', 'ZB00 005', 'ZB00 007'])
  })

  it('moves the hint down when a call is expanded, until the Abweichung itself is marked', () => {
    expect(below(diagramOf(ZB00, [[toZB10]]))).toEqual(['ZB10 002', 'ZB00 003', 'ZB00 004', 'ZB00 005', 'ZB00 007'])
    const open = diagramOf(ZB00, [[toZB10], [toZB10, toZB11]])
    expect(below(open)).not.toContain('ZB10 002')
    expect(open.nodes.find((n) => n.schema === 'ZB11')?.change).toEqual({ change: 'changed', textOnly: false })
  })

  it('follows a PCY-Kette in the PCR-Aufrufbaum and counts a GCY-Selbstaufruf once', () => {
    expect(below(diagramOf({ kind: 'pcr', name: 'ZBP1' }))).toEqual(['ZBP2'])
    expect(below(diagramOf({ kind: 'pcr', name: 'ZBP4' }))).toEqual([])
  })

  it('does not mark a recursive call', () => {
    const diagram = diagramOf(ZB00, [[toZB20], [toZB20, toZB21]])
    expect(below(diagram)).not.toContain('ZB21 002')
    expect(below(diagram)).not.toContain('ZB20 001')
  })

  it('leaves out Nur-Text-Änderungen with „Nur Text ausblenden“', () => {
    expect(below(diagramOf(ZB00, [], { hideTextOnly: true }))).not.toContain('ZB00 007')
  })

  it('shows nothing outside a Vergleich', () => {
    const diagram = buildDiagram(comparison.compare, ZB00, new Set())
    expect(diagram.nodes.some((n) => n.flags.changesBelow)).toBe(false)
  })
})
