/**
 * Überlauf- und Überlagerungserkennung von `accept:real:ui` (#38), hier ohne echte Exporte:
 * dieselbe Funktion, die `accept:real:ui` nach jeder Ansicht aufruft, auf synthetischen Fixtures.
 */
import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { findLayoutProblems, type LayoutProblem } from '../../scripts/accept-real-ui/layout.ts'
import { choose, loadExport } from '../../scripts/accept-real-ui/ui.ts'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

/** Long like the real exports (#31: „je länger der Dateiname, desto stärker fällt es auf“). */
const LONG_NAME = 'D000_unkonv_gross_synthetischer_Abnahmeexport.txt'

const isOverlapOf = (p: LayoutProblem, rawLine: string, source: RegExp) =>
  p.kind === 'overlap' &&
  [p.element.text, p.other.text].some((t) => t.startsWith(rawLine)) &&
  [p.element.text, p.other.text].some((t) => source.test(t))

// Mit dem Fix aus #31 (PR #33) läuft die Rohzeile in der Detailspalte nicht mehr unter die Fundstelle:
// Die Erkennung findet dort weder Überlagerung noch Überlauf. Gegenprobe: Ein Text, der auf die
// Rohzeile gelegt wird (außerhalb des Ablaufdiagramms und seiner Bedienelemente), wird gemeldet.
test('#31 behoben: in der Detailspalte überlagern sich Rohzeile und Fundstelle nicht mehr, ein darübergelegter Text schon', async ({
  page,
}, testInfo) => {
  const path = testInfo.outputPath(LONG_NAME)
  copyFileSync(fixture('long-lines.fixed.txt'), path)
  await loadExport(page, path, 1440)

  const details = await choose(page, 'Schemen', 'ZTL0')
  const schema = await findLayoutProblems(details)
  const source = new RegExp(`^${LONG_NAME.replace('.', '\\.')}:\\d+$`)
  expect(schema.some((p) => isOverlapOf(p, 'ZTL0 001 COM', source))).toBe(false)
  expect(schema.some((p) => p.kind === 'overflow' && p.element.tag === 'code' && p.element.text.startsWith('ZTL0 001'))).toBe(false)

  const pcr = await findLayoutProblems(await choose(page, 'PCRs', 'ZL01'))
  expect(pcr.some((p) => isOverlapOf(p, 'ZL01*****0 1 ADDWT * ELIMI *', source))).toBe(false)

  // Gegenprobe: a text laid onto the raw line in the Detailspalte.
  await details.getByText('ZL01*****0 1 ADDWT * ELIMI *').first().evaluate((raw) => {
    const r = raw.getBoundingClientRect()
    const over = document.createElement('span')
    over.textContent = 'Darübergelegt'
    over.style.position = 'absolute'
    over.style.left = `${r.left + window.scrollX}px`
    over.style.top = `${r.top + window.scrollY}px`
    document.body.appendChild(over)
  })
  const laidOver = await findLayoutProblems(page.locator('body'))
  expect(laidOver.some((p) => isOverlapOf(p, 'ZL01*****0 1 ADDWT * ELIMI *', /^Darübergelegt$/))).toBe(true)
})

for (const width of [1440, 375]) {
  test(`eine Ansicht ohne Überlauf liefert keine Treffer, auch nicht für Abgeschnittenes, Scrollendes und sr-only (${width} px)`, async ({
    page,
  }) => {
    // Ablaufdiagramm mit absichtlich gekürzten Zeilen („…“), scrollende Spalten, sr-only-Beschriftungen
    // im Kopf (375 px). Die Detailspalte zeigt den Export, keine Rohzeilen (die laufen bis #31 über).
    await loadExport(page, fixture('diagram.fixed.txt'), width)
    await choose(page, 'Schemen', 'ZD00')
    await choose(page, 'Exporte', 'diagram.fixed.txt')
    await expect(page.getByRole('region', { name: 'Ablaufdiagramm' })).toBeVisible()
    // Die Seite enthält wirklich Abgeschnittenes (sonst prüft der Test nichts).
    const clipped = await page.evaluate(
      () =>
        [...document.querySelectorAll('body *')].filter(
          (el) => getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth,
        ).length,
    )
    expect(clipped).toBeGreaterThan(0)
    if (width < 768) await expect(page.locator('header .sr-only').first()).toBeAttached()

    expect(await findLayoutProblems(page.locator('body'))).toEqual([])
  })
}
