import { describe, expect, it } from 'vitest'
import { emptyStand, type Stand } from '@/model'
import { addExport } from '@/parser'
import { fixture } from '@/test/fixture'
import { compareScreenshotFile, planCompareViews } from './compare-plan'

const load = (...names: string[]): Stand =>
  names.reduce((stand, name) => {
    const result = addExport(stand, fixture(name))
    if (result.status !== 'accepted') throw new Error(`expected accepted, got ${result.reason}`)
    return result.stand
  }, emptyStand())

describe('planCompareViews', () => {
  it('plans Änderungsliste, Diagramm and the Gegenüberstellungen of the most changed Schema and PCR', () => {
    const plans = planCompareViews(load('compare-below-base.fixed.txt'), load('compare-below-compare.fixed.txt'))
    expect(plans.map((p) => p.view)).toEqual(['change-list', 'diagram-marks', 'schema-comparison', 'pcr-comparison'])
    expect(plans.every((p) => !('skipped' in p))).toBe(true)
  })

  it('skips the Gegenüberstellungen when nothing is geändert', () => {
    const plans = planCompareViews(
      load('compare-noise-base.fixed.txt'),
      load('compare-noise-compare-1.fixed.txt', 'compare-noise-compare-2.fixed.txt'),
    )
    expect(plans.slice(2)).toEqual([
      { view: 'schema-comparison', skipped: 'kein geändertes Schema' },
      { view: 'pcr-comparison', skipped: 'keine geänderte PCR' },
    ])
  })
})

describe('compareScreenshotFile', () => {
  it('names the pair, view, theme and width', () => {
    expect(compareScreenshotFile('D000 alt/neu', 'pcr-comparison', 'dark', 375)).toBe(
      'vergleich-D000-alt-neu__gegenueberstellung-pcr__dunkel__375px.png',
    )
  })
})
