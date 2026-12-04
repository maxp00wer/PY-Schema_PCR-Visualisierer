/**
 * Überlauf- und Überlagerungserkennung von `accept:real:ui` (#38), hier ohne echte Exporte:
 * dieselbe Funktion, die `accept:real:ui` nach jeder Ansicht aufruft, auf synthetischen Fixtures.
 */
import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { findLayoutProblems, type LayoutProblem } from '../../scripts/accept-real-ui/layout.ts'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

/** Long like the real exports (#31: „je länger der Dateiname, desto stärker fällt es auf“). */
const LONG_NAME = 'D000_unkonv_gross_synthetischer_Abnahmeexport.txt'

async function load(page: Page, path: string) {
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(path)
  await expect(page.getByRole('tree', { name: 'Übersicht' })).toBeVisible()
}

async function choose(page: Page, group: 'Exporte' | 'Schemen' | 'PCRs', name: string) {
  const tree = page.getByRole('tree', { name: 'Übersicht' })
  const groupItem = tree.getByRole('treeitem', { name: new RegExp(`^${group} \\(\\d+\\)$`) })
  if ((await groupItem.getAttribute('aria-expanded')) !== 'true') await groupItem.getByText(group, { exact: true }).click()
  await expect(groupItem).toHaveAttribute('aria-expanded', 'true')
  await groupItem.getByRole('treeitem').filter({ has: page.getByText(name, { exact: true }) }).first().click()
  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name })).toBeVisible()
  return details
}

const isOverlapOf = (p: LayoutProblem, rawLine: string, source: RegExp) =>
  p.kind === 'überlagerung' &&
  [p.element.text, p.other.text].some((t) => t.startsWith(rawLine)) &&
  [p.element.text, p.other.text].some((t) => source.test(t))

// Stand ohne den Fix aus #31 (PR #33): Die Rohzeile läuft in der Detailspalte unter die Fundstelle.
// Mit dem Fix findet die Erkennung diese Überlagerung (und den Überlauf der Rohzeile) nicht mehr:
// dann die Erwartungen umdrehen (`toBe(false)`), Testname anpassen.
test('#31 noch offen: in der Detailspalte überlagern sich bei langer Zeile und langem Dateinamen Rohzeile und Fundstelle', async ({
  page,
}, testInfo) => {
  const path = testInfo.outputPath(LONG_NAME)
  copyFileSync(fixture('long-lines.fixed.txt'), path)
  await page.setViewportSize({ width: 1440, height: 900 })
  await load(page, path)

  const schema = await findLayoutProblems(await choose(page, 'Schemen', 'ZTL0'))
  const source = new RegExp(`^${LONG_NAME.replace('.', '\\.')}:\\d+$`)
  expect(schema.some((p) => isOverlapOf(p, 'ZTL0 001 COM', source))).toBe(true)
  expect(schema.some((p) => p.kind === 'überlauf' && p.element.tag === 'code' && p.element.text.startsWith('ZTL0 001'))).toBe(true)

  const pcr = await findLayoutProblems(await choose(page, 'PCRs', 'ZL01'))
  expect(pcr.some((p) => isOverlapOf(p, 'ZL01*****0 1 ADDWT * ELIMI *', source))).toBe(true)
})

for (const width of [1440, 375]) {
  test(`eine Ansicht ohne Überlauf liefert keine Treffer, auch nicht für Abgeschnittenes, Scrollendes und sr-only (${width} px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width < 768 ? 812 : 900 })
    // Ablaufdiagramm mit absichtlich gekürzten Zeilen („…“), scrollende Spalten, sr-only-Beschriftungen
    // im Kopf (375 px). Die Detailspalte zeigt den Export, keine Rohzeilen (die laufen bis #31 über).
    await load(page, fixture('diagram.fixed.txt'))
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
