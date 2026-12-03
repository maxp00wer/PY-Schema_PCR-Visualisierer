import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function pickFiles(page: Page, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(names.map(fixture))
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const group = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const box = async (locator: Locator) => (await locator.boundingBox())!

async function loadDiagram(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await pickFiles(page, 'diagram.fixed.txt')
  await expect(diagram(page)).toBeVisible()
}

test('BLOCK becomes a titled Rahmen around its lines, nested Rahmen are indented', async ({ page }) => {
  await loadDiagram(page)

  const outer = group(page, 'Vorbereitung')
  const inner = group(page, 'Innerer Block')
  await expect(outer).toBeVisible()
  await expect(outer).toContainText('Vorbereitung')
  await expect(inner).toBeVisible()
  // BEG/END lines are no nodes of their own.
  await expect(group(page, /^004 BLOCK/)).toHaveCount(0)

  const o = await box(outer)
  const i = await box(inner)
  const content = await box(group(page, /^007 PRINT/))
  expect(i.x).toBeGreaterThan(o.x)
  expect(content.x).toBeGreaterThan(i.x)
  expect(content.y + content.height).toBeLessThanOrEqual(i.y + i.height)
  expect(i.y + i.height).toBeLessThanOrEqual(o.y + o.height)
})

test('IF forks into „ja“ and „nein“ side by side and merges at ENDIF; ELSE/ENDIF texts are small labels', async ({ page }) => {
  await loadDiagram(page)

  const decision = group(page, /^011 IF/)
  await expect(decision).toBeVisible()
  await expect(decision).toContainText('ZDP1')
  await expect(diagram(page).getByText('ja', { exact: true }).first()).toBeVisible()
  await expect(diagram(page).getByText('nein · Sonst-Zweig', { exact: true })).toBeVisible()
  await expect(group(page, /^013 ELSE/)).toHaveCount(0)

  const yes = await box(group(page, /^012 PIT/))
  const no = await box(group(page, /^014 COPY/))
  expect(Math.abs(no.y - yes.y)).toBeLessThan(1)
  expect(no.x).toBeGreaterThanOrEqual(yes.x + yes.width)

  const merge = group(page, /^015 ENDIF/)
  await expect(merge).toContainText('Ende Bedingung')
  expect((await box(merge)).y).toBeGreaterThan(yes.y + yes.height)

  // IF without ELSE: an empty Nein-Pfad straight to the Zusammenführung.
  await expect(group(page, /^016 IF/)).toBeVisible()
  await expect(group(page, /^018 ENDIF/)).toBeAttached()
  await expect(diagram(page).getByText('nein', { exact: true })).toBeVisible()
})

test('LPBEG/LPEND becomes a Rahmen „Schleife“ with title and a back edge', async ({ page }) => {
  await loadDiagram(page)

  const loop = group(page, 'Schleife IT Schleife ueber Zeitraeume')
  await expect(loop).toBeVisible()
  await expect(loop).toContainText('Schleife IT Schleife ueber Zeitraeume')
  const body = await box(group(page, /^020 ZKUN/))
  const frame = await box(loop)
  expect(body.x).toBeGreaterThan(frame.x)
  expect(body.y + body.height).toBeLessThanOrEqual(frame.y + frame.height)
  await expect(diagram(page).locator('.react-flow__edge-loop')).toHaveCount(1)
})

test('a Klammer that is not closed is marked by symbol, text and tooltip and reaches to the end', async ({ page }) => {
  await loadDiagram(page)
  await tree(page).getByRole('treeitem', { name: 'Schemen (4)', exact: true }).getByText('Schemen').click()
  await tree(page).getByRole('treeitem', { name: /ZD50/ }).click()

  const block = group(page, /^Nie geschlossen/)
  await expect(block).toBeVisible()
  await expect(block).toHaveAttribute('title', 'Nie geschlossen\nKlammer nicht geschlossen')
  await expect(block).toContainText('Klammer nicht geschlossen')

  const decision = group(page, /^002 IF/)
  await expect(decision).toHaveAttribute('title', /Klammer nicht geschlossen$/)
  await expect(decision).toContainText('Klammer nicht geschlossen')

  // Both paths run on separately to the end of the schema, inside the Rahmen; no Zusammenführung.
  const yes = await box(group(page, /^003 WPBP/))
  const no = await box(group(page, /^005 PRINT/))
  const frame = await box(block)
  expect(Math.abs(no.y - yes.y)).toBeLessThan(1)
  expect(no.x).toBeGreaterThan(yes.x)
  expect(no.y + no.height).toBeLessThanOrEqual(frame.y + frame.height)
  await expect(group(page, /^\d{3} ENDIF/)).toHaveCount(0)
})
