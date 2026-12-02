import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function pickFiles(page: Page, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(names.map(fixture))
}

const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const group = (page: Page, label: string, count: number) =>
  tree(page).getByRole('treeitem', { name: `${label} (${count})`, exact: true })

test('a fixed-width Windows-1252 export is recognised and shows its download variant and umlauts', async ({
  page,
}) => {
  await page.goto('/')
  await pickFiles(page, 'single-schema-windows-1252.fixed.txt')

  await expect(page.getByText('1 Export, 1 Schema, 0 PCRs, 0 Diagnosen')).toBeVisible()

  await group(page, 'Exporte', 1).getByText('Exporte').click()
  const exportItem = group(page, 'Exporte', 1).getByRole('treeitem', { name: /single-schema-windows-1252\.fixed\.txt/ })
  await expect(exportItem).toContainText('unkonvertiert')
  await exportItem.click()
  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByText('Download-Variante')).toBeVisible()
  await expect(details.getByText('unkonvertiert')).toBeVisible()

  await group(page, 'Schemen', 1).getByText('Schemen').click()
  const schemaItem = group(page, 'Schemen', 1).getByRole('treeitem', { name: /ZT00/ })
  await expect(schemaItem).toContainText('Synthetisches Testschema für Grundbezüge')
  await schemaItem.click()
  const lines = details.getByRole('listitem')
  await expect(lines).toHaveCount(7)
  expect(await lines.nth(5).locator('code').textContent()).toBe(
    'ZT00 006 PRINT NP   IT   X    1    *   Deaktivierte Druckausgabe',
  )
  await expect(lines.nth(5)).toContainText('single-schema-windows-1252.fixed.txt:9')
})
