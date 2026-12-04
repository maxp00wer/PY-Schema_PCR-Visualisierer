import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })

const firstCopy = (page: Page) => node(page, /^005 COPY/)
const missingCopy = (page: Page) => node(page, /^024 COPY/)
const zd10Lines = (page: Page) => node(page, /^002 WPBP\s+Arbeitsplatz/)
const zd99Lines = (page: Page) => node(page, /^002 WPBP\s+Nachgeliefert/)

test('the Klappzustand, Diagrammwurzel and Detailauswahl survive adding an export; a delivered Unterschema becomes expandable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', 'diagram.fixed.txt')
  await expect(node(page, /^ZD00/)).toBeVisible()

  await firstCopy(page).getByRole('button', { name: 'ZD10 aufklappen' }).click()
  await expect(zd10Lines(page)).toHaveCount(1)
  await expect(missingCopy(page).getByText('Fehlend', { exact: true })).toBeVisible()
  await expect(missingCopy(page).getByRole('button')).toHaveCount(0)

  // Detailauswahl on the export; the Diagrammwurzel stays ZD00.
  const exports = tree(page).getByRole('treeitem', { name: 'Exporte (1)', exact: true })
  await exports.getByText('Exporte').click()
  await exports.getByRole('treeitem', { name: /diagram\.fixed\.txt/ }).click()
  await expect(details(page).getByRole('heading', { name: 'diagram.fixed.txt' })).toBeVisible()

  await choose(page, 'Datei hinzufügen', 'diagram-reload.fixed.txt')
  await expect(tree(page).getByRole('treeitem', { name: 'Exporte (2)', exact: true })).toBeVisible()

  // Root, Detailauswahl and the expanded occurrence are unchanged.
  await expect(node(page, /^ZD00/)).toBeVisible()
  await expect(details(page).getByRole('heading', { name: 'diagram.fixed.txt' })).toBeVisible()
  await expect(zd10Lines(page)).toHaveCount(1)
  await expect(firstCopy(page).getByRole('button', { name: 'ZD10 zuklappen' })).toHaveAttribute('aria-expanded', 'true')

  // The previously missing ZD99 is now expandable at the call and shows its lines.
  await expect(missingCopy(page).getByText('Fehlend', { exact: true })).toHaveCount(0)
  await expect(zd99Lines(page)).toHaveCount(0)
  await missingCopy(page).getByRole('button', { name: 'ZD99 aufklappen' }).click()
  await expect(zd99Lines(page)).toBeVisible()
  await expect(node(page, /^001 COM\s+Nachgeliefertes Unterschema/)).toBeVisible()
})
