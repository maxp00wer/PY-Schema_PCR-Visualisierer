import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

/** Overall acceptance export of #11 (D000 pattern, unconverted, Windows-1252, several pages). */
const FILE = 'd000-acceptance-windows-1252.fixed.txt'
const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function pickFile(page: Page) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture(FILE))
}

const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const group = (page: Page, label: string, count: number) =>
  tree(page).getByRole('treeitem', { name: `${label} (${count})`, exact: true })

test('the D000-style acceptance export shows the expected overview', async ({ page }) => {
  await page.goto('/')
  await pickFile(page)

  await expect(page.getByText('1 Export, 3 Schemen, 10 PCRs, 6 Diagnosen')).toBeVisible()
  await expect(group(page, 'Exporte', 1)).toBeVisible()
  await expect(group(page, 'Hauptschemen', 1)).toBeVisible()
  await expect(group(page, 'Schemen', 3)).toBeVisible()
  await expect(group(page, 'PCRs', 10)).toBeVisible()
  await expect(group(page, 'Fehlend', 5)).toBeVisible()
  await expect(group(page, 'Diagnosen', 6)).toBeVisible()

  // The short PCR name XW3 is a PCR of the export, not a missing object.
  await group(page, 'PCRs', 10).getByText('PCRs').click()
  await expect(group(page, 'PCRs', 10).getByRole('treeitem', { name: /XW3/ })).toBeVisible()
  await group(page, 'Fehlend', 5).getByText('Fehlend').click()
  await expect(group(page, 'Fehlend', 5).getByRole('treeitem', { name: /XW3/ })).toHaveCount(0)
})

test('the D000-style acceptance export shows only the foreign line and clean missing objects as diagnoses', async ({
  page,
}) => {
  await page.goto('/')
  await pickFile(page)

  await group(page, 'Diagnosen', 6).getByText('Diagnosen').click()
  const list = page.getByRole('main').getByRole('region', { name: 'Diagnosenliste' })
  await expect(list.getByRole('heading', { level: 3 })).toHaveText(['Unbekannte Zeile (1)', 'Fehlendes Objekt (5)'])

  const unknownLine = list.getByRole('list', { name: 'Unbekannte Zeile' }).getByRole('listitem')
  await expect(unknownLine).toHaveCount(1)
  await expect(unknownLine).toContainText(`${FILE}:96`)
  await expect(unknownLine.locator('code')).toHaveText('Übertrag aus einer anderen Liste: Seite 7 von 9')

  const missing = list.getByRole('list', { name: 'Fehlendes Objekt' }).getByRole('listitem')
  await expect(missing).toHaveCount(5)
  for (const [i, name] of ['PDC', 'BAU', 'D005', 'XW13', 'DPP1'].entries()) {
    await expect(missing.nth(i)).toContainText(name)
  }
})
