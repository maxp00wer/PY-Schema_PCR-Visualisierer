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

test('loading a tab export shows a summary toast and the overview with counts', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'single-schema.tab.txt')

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
  await pickFiles(page, 'single-schema.tab.txt')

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
  await expect(lines.nth(5)).toContainText('006 PRINT NP   IT   X    1    * Deaktivierte Druckausgabe')
  await expect(lines.nth(5)).toContainText('single-schema.tab.txt:9')
  await expect(lines.nth(5).locator('code')).toHaveClass(/font-mono/)
})

test('PCRs appear in their group with count and a click shows their raw lines with source reference', async ({
  page,
}) => {
  await page.goto('/')
  await pickFiles(page, 'pcr-lines.tab.txt')

  await expect(page.getByText('1 Export, 1 Schema, 4 PCRs, 1 Diagnose')).toBeVisible()
  await group(page, 'PCRs', 4).getByText('PCRs').click()
  const item = group(page, 'PCRs', 4).getByRole('treeitem', { name: /ZP01/ })
  await expect(item).toContainText('PCR')
  await expect(group(page, 'PCRs', 4).getByRole('treeitem', { name: /=AW;/ })).toBeVisible()
  await item.click()

  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name: 'ZP01' })).toBeVisible()
  await expect(details.getByText('2 Fundstellen')).toBeVisible()
  const lines = details.getByRole('listitem')
  await expect(lines).toHaveCount(4)
  await expect(lines.nth(2)).toContainText('ZP01*****=       1 OUTWPPERSBAMT=      ADDWTM100  Kommentar am Zeilenende')
  await expect(lines.nth(2)).toContainText('pcr-lines.tab.txt:8')
  await expect(lines.nth(2).locator('code')).toHaveClass(/font-mono/)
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
  await pickFiles(page, 'single-schema.tab.txt', 'binary.bin')

  await expect(page.getByText('„binary.bin“ wurde nicht geladen')).toBeVisible()
  await expect(group(page, 'Exporte', 1)).toBeVisible()
  await expect(group(page, 'Schemen', 1)).toBeVisible()
  await expect(group(page, 'Diagnosen', 0)).toBeVisible()
})
