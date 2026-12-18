import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand, type XrefHit } from '@/model'
import { fixture } from '@/test/fixture'
import { addExport, onlyViaDeactivated, type AddExportResult } from './index'

function accepted(result: AddExportResult) {
  if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
  return result
}

const load = (...names: string[]) =>
  names.reduce((stand, name) => accepted(addExport(stand, fixture(name))).stand, emptyStand())

/** [PCR, line number of the Fundstelle, only reachable via deactivated calls]. */
const brief = (hits: readonly XrefHit[] | undefined) =>
  hits?.map((h) => [h.pcr, h.source.line, h.onlyViaDeactivated])

const operation = (stand: Stand, name: string) => brief(stand.index.operations.get(name))

describe('addExport: cross-reference index', () => {
  const file = 'xref-index.fixed.txt'

  describe('operations', () => {
    it('lists every PCR with PCR line and Fundstelle that uses an operation', () => {
      const stand = load(file)
      expect(operation(stand, 'ADDWT')).toEqual([
        ['ZP70', 6, false],
        ['ZP70', 7, false],
      ])
      const [hit] = stand.index.operations.get('ADDWTE')!
      expect(hit.line).toBe(stand.pcrs.get('ZP70')!.lines[0])
      expect(hit.source).toEqual({ fileName: file, line: 6 })
    })

    it('also indexes unknown operations', () => {
      expect(operation(load(file), 'ZZZ99')).toEqual([
        ['ZP70', 7, false],
        ['ZP72', 12, false],
      ])
    })
  })

  describe('wage types', () => {
    const roles = (stand: Stand, wageType: string) =>
      stand.index.wageTypes.get(wageType)?.map((h) => [h.role, h.pcr, h.source.line])

    it('indexes the wage type field of a PCR line as processed and the operand of a writing operation as generated', () => {
      const stand = load(file)
      expect(roles(stand, '1000')).toEqual([
        ['generated', 'ZP70', 6],
        ['processed', 'ZP70', 7],
      ])
      expect(roles(stand, '2001')).toEqual([['generated', 'ZP71', 9]])
      expect(roles(stand, '/101')).toEqual([['generated', 'ZP73', 10]])
      expect(stand.index.wageTypes.get('1000')![1].line).toBe(stand.pcrs.get('ZP70')!.lines[1])
    })

    it('does not index `****` nor pure `*` operands', () => {
      const keys = [...load(file).index.wageTypes.keys()]
      expect(keys).toEqual(['1000', '2000', '2001', '/101'])
    })
  })

  describe('only reachable via deactivated calls', () => {
    it('flags the entries of a PCR called only from a deactivated schema line, also further down the call path', () => {
      const stand = load(file)
      expect(operation(stand, 'SUBWT')).toEqual([['ZP71', 9, true]])
      expect(brief(stand.index.wageTypes.get('2000'))).toEqual([['ZP71', 9, true]])
      // ZP73 is called via PCY from ZP71, which is only reachable via the deactivated call.
      expect(operation(stand, 'ADDNA')).toEqual([['ZP73', 10, true]])
    })

    it('does not flag a PCR that is called from a deactivated and additionally from an active schema line', () => {
      expect(operation(load(file), 'ZZZ99')).toContainEqual(['ZP72', 12, false])
    })

    it('answers per object (schema or PCR) with the same definition as the hits', () => {
      const stand = load(file)
      const only = (kind: 'schema' | 'pcr', name: string) => onlyViaDeactivated(stand, { kind, name })
      expect(['ZP70', 'ZP71', 'ZP72', 'ZP73'].map((name) => only('pcr', name))).toEqual([false, true, false, true])
      expect(only('schema', 'ZT70')).toBe(false)
      expect(only('schema', 'ZP71')).toBe(false)

      const nesting = load('subschema-nesting.fixed.txt')
      expect(onlyViaDeactivated(nesting, { kind: 'schema', name: 'ZT13' })).toBe(true)
      expect(onlyViaDeactivated(nesting, { kind: 'schema', name: 'ZT12' })).toBe(false)
    })
  })

  describe('calls', () => {
    const callers = (stand: Stand, name: string) =>
      stand.index.calls
        .get(name)
        ?.map((c) => [c.from.kind, c.source.line, c.deactivated, c.missing, c.onlyViaDeactivated])

    it('lists the calls of every called object with Fundstelle, deactivated flag and reachability', () => {
      const stand = load(file)
      expect([...stand.index.calls.keys()]).toEqual(['ZP70', 'ZP71', 'ZP73', 'ZP72'])
      expect(callers(stand, 'ZP72')).toEqual([
        ['schema-line', 11, true, false, false],
        ['schema-line', 13, false, false, false],
      ])
      // The PCY call sits in ZP71, which is only reachable via the deactivated call.
      expect(callers(stand, 'ZP73')).toEqual([['pcr-line', 9, false, false, true]])
      expect(stand.index.calls.get('ZP73')![0]).toMatchObject(stand.calls.find((c) => c.to.name === 'ZP73')!)
    })

    it('marks calls on missing objects', () => {
      const stand = load('pcr-calls.fixed.txt')
      expect(callers(stand, 'ZP63')).toEqual([['schema-line', 10, false, true, false]])
      expect(callers(stand, 'ZP60')).toEqual([['schema-line', 5, false, false, false]])
    })
  })

  it('rebuilds the index for the whole Stand after every addition', () => {
    const first = load('pcr-calls.fixed.txt')
    expect(first.index.calls.get('ZP65')?.map((c) => c.missing)).toEqual([true])
    expect(operation(first, 'ADDWT')?.map(([pcr]) => pcr)).toEqual(['ZP60', 'ZP61', 'ZP64'])

    const second = load('pcr-calls.fixed.txt', 'pcr-calls-more.fixed.txt')
    expect(second.index.calls.get('ZP65')?.map((c) => c.missing)).toEqual([false])
    expect(operation(second, 'ADDWT')).toEqual([
      ['ZP60', 6, false],
      ['ZP61', 7, false],
      // ZP64 is only called by a deactivated ACTIO line.
      ['ZP64', 12, true],
      ['ZP65', 6, false],
    ])
    expect(second.index.operations.get('ADDWT')![3].source.fileName).toBe('pcr-calls-more.fixed.txt')
  })
})
