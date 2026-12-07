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

test('missing PCRs appear in the group Fehlend and a click shows their callers with Fundstelle', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'pcr-calls.fixed.txt')

  await expect(group(page, 'PCRs', 4)).toBeVisible()
  await expect(group(page, 'Diagnosen', 3)).toBeVisible()
  const missing = group(page, 'Fehlend', 3)
  await missing.getByText('Fehlend').click()
  await expect(missing.getByRole('treeitem', { name: /ZP63/ })).toContainText('PCR')

  const details = page.getByRole('complementary', { name: 'Details' })
  const callers = details.getByRole('list', { name: 'Aufgerufen aus' }).getByRole('listitem')

  // Called from schema lines via PIT, one of them deactivated.
  await missing.getByRole('treeitem', { name: /ZP69/ }).click()
  await expect(details.getByRole('heading', { name: 'ZP69' })).toBeVisible()
  await expect(details.getByText('Fehlt im Stand')).toBeVisible()
  await expect(callers).toHaveCount(2)
  await expect(callers.nth(0)).toContainText(/ZT60\s+006\s+PIT\s+ZP69/)
  await expect(callers.nth(0)).toContainText('pcr-calls.fixed.txt:13')
  await expect(callers.nth(1)).toContainText('deaktiviert')
  await expect(callers.nth(1)).toContainText('pcr-calls.fixed.txt:14')

  // Called from a PCR line via GCY: the calling PCR line is shown.
  await missing.getByRole('treeitem', { name: /ZP65/ }).click()
  await expect(details.getByRole('heading', { name: 'ZP65' })).toBeVisible()
  await expect(callers).toHaveCount(1)
  await expect(callers.nth(0)).toContainText(/ZP62\*{5}\s+GCY ZP65/)
  await expect(callers.nth(0)).toContainText('pcr-calls.fixed.txt:9')
})
