import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function pickFiles(page: Page, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(names.map(fixture))
}

const group = (page: Page, label: string, count: number) =>
  page.getByRole('tree', { name: 'Übersicht' }).getByRole('treeitem', { name: `${label} (${count})`, exact: true })

test('a Fall ohne Elternfall appears in the Diagnosenliste with its own label, severity, PCR and Fundstelle', async ({
  page,
}) => {
  await page.goto('/')
  await pickFiles(page, 'pcr-tree.fixed.txt')

  // Two cases without parent, the unknown operation QQQ12 and the missing PCR ZB99.
  await group(page, 'Diagnosen', 4).getByText('Diagnosen').click()

  const list = page.getByRole('main').getByRole('region', { name: 'Diagnosenliste' })
  await expect(list.getByRole('heading', { name: 'Fall ohne Elternfall (2)' })).toBeVisible()

  const entries = list.getByRole('list', { name: 'Fall ohne Elternfall' }).getByRole('listitem')
  await expect(entries).toHaveCount(2)
  await expect(entries.nth(0)).toContainText('Fall ohne Elternfall')
  await expect(entries.nth(0)).toContainText('Hinweis')
  await expect(entries.nth(0)).toContainText('ZB07')
  await expect(entries.nth(0)).toContainText('pcr-tree.fixed.txt:39')
  await expect(entries.nth(0).locator('code')).toHaveText('ZB07*****1 = <     ADDWT /301')
  await expect(entries.nth(1)).toContainText('pcr-tree.fixed.txt:40')
})

test('a single Fall ohne Elternfall in the overview tree is labelled and highlighted in the list', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'pcr-tree.fixed.txt')

  await group(page, 'Diagnosen', 4).getByText('Diagnosen').click()
  const item = group(page, 'Diagnosen', 4).getByRole('treeitem', { name: /pcr-tree\.fixed\.txt:39/ })
  await expect(item).toContainText('Fall ohne Elternfall')
  await item.click()

  const entry = page
    .getByRole('region', { name: 'Diagnosenliste' })
    .getByRole('list', { name: 'Fall ohne Elternfall' })
    .getByRole('listitem')
    .nth(0)
  await expect(entry).toHaveAttribute('aria-current', 'true')
})
