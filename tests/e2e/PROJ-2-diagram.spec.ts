import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function pickFiles(page: Page, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(names.map(fixture))
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })

async function loadDiagram(page: Page) {
  await page.goto('/')
  await pickFiles(page, 'diagram.fixed.txt')
  await expect(diagram(page)).toBeVisible()
}

test('after the import the first main schema appears as Ablaufdiagramm without another click', async ({ page }) => {
  await loadDiagram(page)

  const root = node(page, /^ZD00/)
  await expect(root).toBeVisible()
  await expect(root.getByText('SCH', { exact: true })).toBeVisible()
  await expect(details(page).getByRole('heading', { name: 'ZD00' })).toBeVisible()
  await expect(page.getByText('Wähle links ein Schema oder eine PCR aus')).toHaveCount(0)

  // One process node per schema line, in the compact mono form; comments merged, empty lines left out.
  await expect(node(page, '005 COPY  ZD10                Erster Aufruf des Unterschemas')).toBeVisible()
  const comment = node(page, /^001 COM/)
  await expect(comment).toContainText('Kommentarkopf zweite Zeile')
  await expect(comment).toContainText('Kommentarkopf dritte Zeile')
  await expect(node(page, /^010/)).toHaveCount(0)
  await expect(details(page).getByRole('list', { name: 'Zeilen' }).getByText('ZD00 010', { exact: true })).toBeVisible()
})

test('a long line is cut in the node and complete in the tooltip', async ({ page }) => {
  await loadDiagram(page)

  const long = node(page, /^007 PRINT/)
  await expect(long).toHaveAttribute('title', '007 PRINT NP   IT             Druck im inneren Block mit langem Text')
  const label = long.locator('code')
  expect(await label.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
})

test('choosing a sub-schema in the overview makes it the Diagrammwurzel', async ({ page }) => {
  await loadDiagram(page)

  await tree(page).getByRole('treeitem', { name: 'Schemen (4)', exact: true }).getByText('Schemen').click()
  await tree(page).getByRole('treeitem', { name: /ZD10/ }).click()

  const root = node(page, /^ZD10/)
  await expect(root).toBeVisible()
  await expect(root.getByText('USC', { exact: true })).toBeVisible()
  await expect(node(page, /^002 WPBP/)).toBeVisible()
  await expect(node(page, /^ZD00/)).toHaveCount(0)
  await expect(details(page).getByRole('heading', { name: 'ZD10' })).toBeVisible()

  // Diagnoses replace the centre as in PROJ-1, and the diagram comes back with the next schema.
  await tree(page).getByRole('treeitem', { name: /^Diagnosen/ }).getByText('Diagnosen').click()
  await expect(page.getByRole('region', { name: 'Diagnosenliste' })).toBeVisible()
  await expect(diagram(page)).toHaveCount(0)
  await tree(page).getByRole('treeitem', { name: /ZD00/ }).first().click()
  await expect(node(page, /^ZD00/)).toBeVisible()
})

test('the diagram starts at the top with 100 % zoom; zoom buttons, wheel and Ctrl+wheel work', async ({ page }) => {
  await loadDiagram(page)
  const root = node(page, /^ZD00/)
  const box = async () => (await root.boundingBox())!
  const view = (await diagram(page).boundingBox())!

  const start = await box()
  expect(start.width).toBe(520)
  expect(start.y - view.y).toBeLessThan(60)
  expect(start.x - view.x).toBeLessThan(60)

  await diagram(page).getByRole('button', { name: 'Zoom +' }).click()
  await expect.poll(async () => (await box()).width).toBeGreaterThan(520)
  await diagram(page).getByRole('button', { name: 'Zoom −' }).click()
  await diagram(page).getByRole('button', { name: 'Zoom −' }).click()
  await expect.poll(async () => (await box()).width).toBeLessThan(520)
  await diagram(page).getByRole('button', { name: 'Einpassen' }).click()
  await expect(node(page, /^028 COPY/)).toBeInViewport()

  // Mouse wheel pans, Ctrl+wheel zooms (measured at a node in the middle that stays in view).
  await loadDiagram(page)
  const middle = node(page, /^012 PIT/)
  const middleBox = async () => (await middle.boundingBox())!
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2)
  const before = await middleBox()
  await page.mouse.wheel(0, 200)
  await expect.poll(async () => (await middleBox()).y).toBeLessThan(before.y - 50)
  expect((await middleBox()).width).toBe(520)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -200)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await middleBox()).width).toBeGreaterThan(520)
})

test('only elements in view are rendered', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  await loadDiagram(page)

  await expect(node(page, /^005 COPY/)).toBeVisible()
  await expect(node(page, /^028 COPY/)).toHaveCount(0)

  const view = (await diagram(page).boundingBox())!
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2)
  // Scroll down step by step until the last line comes into view.
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 300)
      return node(page, /^028 COPY/).count()
    })
    .toBeGreaterThan(0)
  await expect(node(page, /^028 COPY/)).toBeVisible()
  await expect(node(page, /^005 COPY/)).toHaveCount(0)
})
