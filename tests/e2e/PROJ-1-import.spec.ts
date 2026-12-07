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

test('empty state offers file selection and both privacy notes', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('RPDASC00-Export hierher ziehen')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Datei auswählen' })).toBeVisible()
  await expect(page.getByText(/nur in deinem Browser gelesen\. Nichts wird hochgeladen/)).toBeVisible()
  await expect(page.getByText(/Nichts wird gespeichert, auch nicht im Browser/)).toBeVisible()
})

test('file chooser allows selecting several files', async ({ page }) => {
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  expect((await chooser).isMultiple()).toBe(true)
})

test('loading an export shows a summary toast and the overview with counts', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'single-schema.fixed.txt')

  await expect(page.getByText('1 Export, 1 Schema, 0 PCRs, 0 Diagnosen')).toBeVisible()
  await expect(group(page, 'Exporte', 1)).toBeVisible()
  await expect(group(page, 'Hauptschemen', 1)).toBeVisible()
  await expect(group(page, 'Schemen', 1)).toBeVisible()
  await expect(group(page, 'PCRs', 0)).toBeVisible()
  await expect(group(page, 'Fehlend', 0)).toBeVisible()
  await expect(group(page, 'Diagnosen', 0)).toBeVisible()

  // Groups appear in the agreed order; empty groups cannot be expanded.
  const labels = await tree(page).locator(':scope > [role=treeitem]').evaluateAll((els) =>
    els.map((el) => el.getAttribute('aria-label')),
  )
  expect(labels).toEqual(['Exporte (1)', 'Hauptschemen (1)', 'Schemen (1)', 'PCRs (0)', 'Fehlend (0)', 'Diagnosen (0)'])
  await expect(group(page, 'PCRs', 0)).not.toHaveAttribute('aria-expanded')
  await expect(group(page, 'Schemen', 1)).toHaveAttribute('aria-expanded', 'false')
})

test('clicking a schema shows its raw lines with source reference in mono', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'single-schema.fixed.txt')

  await group(page, 'Schemen', 1).getByText('Schemen').click()
  const item = group(page, 'Schemen', 1).getByRole('treeitem', { name: /ZT00/ })
  await expect(item).toContainText('SCH')
  await expect(item).toContainText('Synthetisches Testschema für Grundbezüge')
  await item.click()

  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name: 'ZT00' })).toBeVisible()
  await expect(details.getByText('1 Fundstelle')).toBeVisible()
  const lines = details.getByRole('listitem')
  await expect(lines).toHaveCount(7)
  // The raw line exactly as in the export (blanks kept), muted with its * marker.
  expect(await lines.nth(5).locator('code').textContent()).toBe(
    'ZT00 006 PRINT NP   IT   X    1    *   Deaktivierte Druckausgabe',
  )
  await expect(lines.nth(5)).toHaveClass(/text-muted-foreground/)
  await expect(lines.nth(5)).toContainText('single-schema.fixed.txt:9')
  await expect(lines.nth(5).locator('code')).toHaveClass(/font-mono/)
  await expect(lines.nth(5).locator('code')).toHaveCSS('white-space', 'pre')
})

test('PCRs appear in their group with count and a click shows their raw lines with source reference', async ({
  page,
}) => {
  await page.goto('/')
  await pickFiles(page, 'pcr-lines.fixed.txt')

  await expect(page.getByText('1 Export, 1 Schema, 4 PCRs, 2 Diagnosen')).toBeVisible()
  await group(page, 'PCRs', 4).getByText('PCRs').click()
  const item = group(page, 'PCRs', 4).getByRole('treeitem', { name: /ZP01/ })
  await expect(item).toContainText('PCR')
  await expect(group(page, 'PCRs', 4).getByRole('treeitem', { name: /=AW;/ })).toBeVisible()
  await item.click()

  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name: 'ZP01' })).toBeVisible()
  await expect(details.getByText('2 Fundstellen')).toBeVisible()
  await details.getByRole('button', { name: 'Rohzeilen' }).click()
  const lines = details.getByRole('list', { name: 'Zeilen' }).getByRole('listitem')
  await expect(lines).toHaveCount(4)
  await expect(lines.nth(2)).toContainText('ZP01*****=       1 OUTWPPERSBAMT=      ADDWTM100  Kommentar am Zeilenende')
  await expect(lines.nth(2)).toContainText('pcr-lines.fixed.txt:8')
  await expect(lines.nth(2).locator('code')).toHaveClass(/font-mono/)
})

test('main schemas group with count, badges SCH for main and USC for called schemas', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'subschema-nesting.fixed.txt', 'missing-schema.fixed.txt')

  await expect(group(page, 'Hauptschemen', 2)).toBeVisible()
  await expect(group(page, 'Schemen', 5)).toBeVisible()

  await group(page, 'Hauptschemen', 2).getByText('Hauptschemen').click()
  const main = group(page, 'Hauptschemen', 2).getByRole('treeitem')
  await expect(main).toHaveCount(2)
  await expect(main.nth(0)).toContainText('ZT10')
  await expect(main.nth(1)).toContainText('ZT20')

  await group(page, 'Schemen', 5).getByText('Schemen').click()
  const schemas = group(page, 'Schemen', 5)
  await expect(schemas.getByRole('treeitem', { name: /ZT10/ })).toContainText('SCH')
  await expect(schemas.getByRole('treeitem', { name: /ZT11/ })).toContainText('USC')
  await expect(schemas.getByRole('treeitem', { name: /ZT13/ })).toContainText('USC')
})

test('clicking a missing object shows its callers with Fundstelle', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'missing-schema.fixed.txt')

  await expect(group(page, 'Fehlend', 1)).toBeVisible()
  await expect(group(page, 'Diagnosen', 1)).toBeVisible()
  await group(page, 'Fehlend', 1).getByText('Fehlend').click()
  await group(page, 'Fehlend', 1).getByRole('treeitem', { name: /ZT29/ }).click()

  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name: 'ZT29' })).toBeVisible()
  await expect(details.getByText('Fehlt im Stand')).toBeVisible()
  const callers = details.getByRole('list', { name: 'Aufgerufen aus' }).getByRole('listitem')
  await expect(callers).toHaveCount(2)
  await expect(callers.nth(0)).toContainText(/ZT20\s+002\s+COPY\s+ZT29/)
  await expect(callers.nth(0)).toContainText('missing-schema.fixed.txt:5')
  await expect(callers.nth(1)).toContainText(/ZT20\s+003\s+COPY\s+ZT29/)
  await expect(callers.nth(1)).toContainText('deaktiviert')
  await expect(callers.nth(1)).toContainText('missing-schema.fixed.txt:6')
})

test('a deactivated schema line is muted and marked with *', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'subschema-nesting.fixed.txt')

  await group(page, 'Schemen', 4).getByText('Schemen').click()
  await group(page, 'Schemen', 4).getByRole('treeitem', { name: /ZT10/ }).click()

  const lines = page.getByRole('complementary', { name: 'Details' }).getByRole('listitem')
  await expect(lines).toHaveCount(4)
  expect(await lines.nth(2).locator('code').textContent()).toBe('ZT10 003 COPY  ZT13                *   Deaktiviertes Unterschema')
  await expect(lines.nth(2)).toHaveClass(/text-muted-foreground/)
  await expect(lines.nth(1)).not.toHaveClass(/text-muted-foreground/)
})

test('an unrecognised file is rejected with an error toast and the Stand stays unchanged', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'foreign-text.txt')

  await expect(page.getByText('„foreign-text.txt“ wurde nicht geladen')).toBeVisible()
  await expect(page.getByText(/Kein Schema und keine PCR erkannt/)).toBeVisible()
  await expect(page.getByText('RPDASC00-Export hierher ziehen')).toBeVisible()
})

test('a rejected file next to a valid one leaves the loaded Stand untouched', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'single-schema.fixed.txt', 'binary.bin')

  await expect(page.getByText('„binary.bin“ wurde nicht geladen')).toBeVisible()
  await expect(group(page, 'Exporte', 1)).toBeVisible()
  await expect(group(page, 'Schemen', 1)).toBeVisible()
  await expect(group(page, 'Diagnosen', 0)).toBeVisible()
})
