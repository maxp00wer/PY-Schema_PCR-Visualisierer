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

test('a fixed-width Windows-1252 export is recognised and shows its umlauts', async ({
  page,
}) => {
  await page.goto('/')
  await pickFiles(page, 'single-schema-windows-1252.fixed.txt')

  await expect(page.getByText('1 Export, 1 Schema, 0 PCRs, 0 Diagnosen')).toBeVisible()

  await group(page, 'Exporte', 1).getByText('Exporte').click()
  const exportItem = group(page, 'Exporte', 1).getByRole('treeitem', { name: /single-schema-windows-1252\.fixed\.txt/ })
  await exportItem.click()
  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name: 'single-schema-windows-1252.fixed.txt' })).toBeVisible()
  await expect(details.getByText('Download-Variante')).toHaveCount(0)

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

const TAB_HINT =
  'Dieser Export wurde als ‚Text mit Tabulatoren‘ gespeichert. Bitte in der SAP GUI erneut als ‚unkonvertiert‘ speichern'

test('an export saved as „Text mit Tabulatoren“ is rejected with a hint to save it again as „unkonvertiert“', async ({
  page,
}) => {
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (
    await chooser
  ).setFiles({
    name: 'schema-tab.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('ZT00\t001\tCOM\t\t\t\t\t\tKommentar\nZT00\t002\tPRINT\tNP\tIT\tX\t1\t*\tDeaktiviert\n'),
  })

  await expect(page.getByText('„schema-tab.txt“ wurde nicht geladen')).toBeVisible()
  await expect(page.getByText(TAB_HINT, { exact: false })).toBeVisible()
  await expect(page.getByText('RPDASC00-Export hierher ziehen')).toBeVisible()
})

test('a tab export with only 6 fields per schema line is rejected as tab variant and leaves the Stand unchanged', async ({
  page,
}) => {
  await page.goto('/')
  await pickFiles(page, 'single-schema.fixed.txt', 'tab-variant-6-fields.txt')

  await expect(page.getByText('„tab-variant-6-fields.txt“ wurde nicht geladen')).toBeVisible()
  await expect(page.getByText(TAB_HINT, { exact: false })).toBeVisible()
  await expect(page.getByText(/Kein Schema und keine PCR erkannt/)).toHaveCount(0)
  await expect(group(page, 'Exporte', 1)).toBeVisible()
  await expect(group(page, 'Schemen', 1)).toBeVisible()
})
