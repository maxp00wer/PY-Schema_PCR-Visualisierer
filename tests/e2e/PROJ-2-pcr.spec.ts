import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('diagram.fixed.txt'))
  await expect(diagram(page)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })

test('a PCR call in the schema expands along the PCY chain; a line with two PCRs shows both', async ({ page }) => {
  await load(page)

  const pit = node(page, /^012 PIT/)
  await expect(pit.getByText('PCR', { exact: true })).toBeVisible()
  await pit.getByRole('button', { name: 'ZDP2 aufklappen' }).click()

  // ZDP2 calls ZDP3 from two lines; ZDP3 calls ZDP4, which calls nothing.
  const zdp3 = node(page, /^ZDP3/)
  await expect(zdp3).toBeVisible()
  await expect(zdp3.getByText('2 Aufrufe')).toBeVisible()
  await zdp3.getByRole('button', { name: 'ZDP3 aufklappen' }).click()
  const zdp4 = node(page, /^ZDP4/)
  await expect(zdp4).toBeVisible()
  await expect(zdp4.getByRole('button')).toHaveCount(0)

  // IF with a PCR in Par1: decision node and Aufklapp-Pfeil at once.
  await node(page, /^011 IF/).getByRole('button', { name: 'ZDP1 aufklappen' }).click()
  await expect(node(page, /^ZDP5/)).toBeVisible()

  // Two PCR calls in one line: both PCRs as single nodes, ZDPB expands on.
  await node(page, /^020 ZKUN/).getByRole('button', { name: 'ZDPA, ZDPB aufklappen' }).click()
  await expect(node(page, /^ZDPA/)).toBeVisible()
  await expect(node(page, /^ZDPA/).getByRole('button')).toHaveCount(0)
  await node(page, /^ZDPB/).getByRole('button', { name: 'ZDPB aufklappen' }).click()
  await expect(node(page, /^ZDP7/)).toBeVisible()

  // A missing PCR: warning text and symbol, no arrow.
  const missing = node(page, /^025 PIT/)
  await expect(missing.getByText('Fehlend', { exact: true })).toBeVisible()
  await expect(missing.getByRole('button')).toHaveCount(0)
})

test('choosing a PCR in the overview shows its PCR-Aufrufbaum; recursion is marked and not expandable', async ({ page }) => {
  await load(page)

  await tree(page).getByRole('treeitem', { name: /^PCRs/ }).getByText('PCRs').click()
  await tree(page).getByRole('treeitem', { name: /ZDP2/ }).click()

  const root = node(page, /^ZDP2/).first()
  await expect(root).toBeVisible()
  await expect(root.getByText('2 Zweige')).toBeVisible()
  await expect(node(page, /^ZDP3/)).toBeVisible()
  await expect(node(page, /^012 PIT/)).toHaveCount(0)
  await expect(details(page).getByRole('heading', { name: 'ZDP2' })).toBeVisible()

  await tree(page).getByRole('treeitem', { name: /ZDP6/ }).click()
  const self = node(page, /^ZDP6/)
  await expect(self).toHaveCount(2)
  await expect(self.nth(1).getByText('Rekursion')).toBeVisible()
  await expect(self.nth(1).getByRole('button')).toHaveCount(0)
})
