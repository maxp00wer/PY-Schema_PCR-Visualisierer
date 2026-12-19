/// <reference lib="dom" />
// DOM types for the DataTransfer built inside the page (drop test).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

const BASE = 'compare-objects-base.fixed.txt'
const COMPARE = 'compare-objects-compare.fixed.txt'
const MORE = 'compare-pcr-base.fixed.txt'
const TAB = 'tab-variant-6-fields.txt'
const FOREIGN = 'foreign-text.txt'

const banner = (page: Page) => page.getByRole('banner')
const exampleMark = (page: Page) => page.getByRole('note', { name: 'Beispieldaten' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const heading = (page: Page) => page.getByRole('complementary', { name: 'Details' }).getByRole('heading', { level: 2 })
const group = (page: Page, label: string, count: number) =>
  overview(page).getByRole('treeitem', { name: `${label} (${count})`, exact: true })

async function choose(page: Page, button: string, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await banner(page).getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(names.map(fixture))
}
const addFiles = (page: Page, ...names: string[]) => choose(page, 'Datei hinzufügen', ...names)
const compareWith = (page: Page, ...names: string[]) => choose(page, 'Vergleichen mit …', ...names)

/** Drops fixtures anywhere on the window. */
async function drop(page: Page, ...names: string[]) {
  const files = names.map((name) => [readFileSync(fixture(name), 'utf8'), name] as const)
  const dataTransfer = await page.evaluateHandle((contents) => {
    const dt = new DataTransfer()
    for (const [text, fileName] of contents) dt.items.add(new File([text], fileName, { type: 'text/plain' }))
    return dt
  }, files)
  const target = page.getByRole('complementary', { name: 'Details' })
  await target.dispatchEvent('dragenter', { dataTransfer })
  await target.dispatchEvent('dragover', { dataTransfer })
  await target.dispatchEvent('drop', { dataTransfer })
}

async function openExample(page: Page, url = '/') {
  await page.setViewportSize({ width: 1600, height: 1200 })
  await page.goto(url)
  if (url === '/') await page.getByRole('main').getByRole('button', { name: 'Beispiel laden' }).click()
  await expect(exampleMark(page)).toBeVisible()
  await expect(heading(page)).toHaveText('ZABR')
}

/** The gewöhnliche Stand of BASE alone, as after loading it on the empty start page. */
async function expectOwnStand(page: Page) {
  await expect(exampleMark(page)).toHaveCount(0)
  await expect(changes(page)).toHaveCount(0)
  await expect(heading(page)).toHaveText('ZC00')
  await expect(node(page, /^ZC00/)).toBeVisible()
  await expect(group(page, 'Hauptschemen', 1)).toBeVisible()
  await expect(overview(page).getByRole('treeitem', { name: /ZABR/ })).toHaveCount(0)
  await expect(page.getByText('1 Export, 4 Schemen, 3 PCRs, 0 Diagnosen')).toBeVisible()
  await expect(banner(page).getByRole('button', { name: 'Vergleichen mit …' })).toBeVisible()
}

test('a file chosen with „Datei hinzufügen“ replaces the Beispiel; ?beispiel leaves the address', async ({ page }) => {
  await openExample(page, '/?quelle=dsag&beispiel')

  await addFiles(page, BASE)

  await expectOwnStand(page)
  expect(new URL(page.url()).search).toBe('?quelle=dsag')
  await page.reload()
  await expect(exampleMark(page)).toHaveCount(0)
  await expect(page.getByText('Noch keine Datei geladen.')).toBeVisible()
})

test('a dropped file replaces the Beispiel', async ({ page }) => {
  await openExample(page)

  await drop(page, BASE)

  await expectOwnStand(page)
})

test('„Vergleichen mit …“ with the Beispiel starts no Vergleich but makes the files the gewöhnlichen Stand', async ({
  page,
}) => {
  await openExample(page)

  await compareWith(page, BASE, MORE)

  await expect(exampleMark(page)).toHaveCount(0)
  await expect(changes(page)).toHaveCount(0)
  await expect(overview(page)).toBeVisible()
  await expect(page.getByText(/^2 Exporte, /)).toBeVisible()
  await expect(overview(page).getByRole('treeitem', { name: /ZABR/ })).toHaveCount(0)
  await expect(heading(page)).toHaveText('ZC00')
})

test('a rejected file leaves the Beispiel with „Beispieldaten“ and shows the usual error message', async ({ page }) => {
  await openExample(page)

  await addFiles(page, TAB)
  await expect(page.getByText(`„${TAB}“ wurde nicht geladen`)).toBeVisible()
  await expect(page.getByText(/als ‚Text mit Tabulatoren‘ gespeichert/)).toBeVisible()
  await drop(page, FOREIGN)
  await expect(page.getByText(`„${FOREIGN}“ wurde nicht geladen`)).toBeVisible()
  await compareWith(page, FOREIGN)

  await expect(exampleMark(page)).toBeVisible()
  await expect(changes(page)).toHaveCount(0)
  await expect(heading(page)).toHaveText('ZABR')
  await expect(group(page, 'Schemen', 6)).toBeVisible()
  await expect(node(page, /^006 COPY/).getByRole('button', { name: 'ZBRU zuklappen' })).toHaveAttribute('aria-expanded', 'true')
})

test('of several files only the accepted ones form the new Stand', async ({ page }) => {
  await openExample(page)

  await addFiles(page, TAB, BASE, FOREIGN)

  await expect(page.getByText(`„${TAB}“ wurde nicht geladen`)).toBeVisible()
  await expect(page.getByText(`„${FOREIGN}“ wurde nicht geladen`)).toBeVisible()
  await expectOwnStand(page)
})

test('with an own Stand, adding merges and „Vergleichen mit …“ starts the Vergleich as before', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1200 })
  await page.goto('/')
  await drop(page, BASE)
  await expect(heading(page)).toHaveText('ZC00')

  await addFiles(page, MORE)
  await expect(page.getByText(/^2 Exporte, /)).toBeVisible()
  await expect(exampleMark(page)).toHaveCount(0)

  await compareWith(page, COMPARE)
  await expect(changes(page)).toBeVisible()
  await expect(exampleMark(page)).toHaveCount(0)
})
