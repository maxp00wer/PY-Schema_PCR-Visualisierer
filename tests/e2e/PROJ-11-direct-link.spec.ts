import { expect, test, type Page } from '@playwright/test'

const loadButton = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Beispiel laden' })
const exampleMark = (page: Page) => page.getByRole('note', { name: 'Beispieldaten' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const heading = (page: Page) => page.getByRole('complementary', { name: 'Details' }).getByRole('heading', { level: 2 })
const resetButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Neu beginnen' })
const resetDialog = (page: Page) => page.getByRole('alertdialog')

async function expectExample(page: Page) {
  await expect(diagram(page)).toBeVisible()
  await expect(heading(page)).toHaveText('ZABR')
  await expect(exampleMark(page)).toBeVisible()
  await expect(node(page, /^006 COPY/).getByRole('button', { name: 'ZBRU zuklappen' })).toHaveAttribute('aria-expanded', 'true')
  await expect(diagram(page).getByRole('button', { name: /^Z\w+ zuklappen$/ })).toHaveCount(1)
}

async function expectStartPage(page: Page) {
  await expect(loadButton(page)).toBeVisible()
  await expect(page.getByText('Noch keine Datei geladen.')).toBeVisible()
  await expect(exampleMark(page)).toHaveCount(0)
  await expect(diagram(page)).toHaveCount(0)
}

test('?beispiel opens the Beispiel at once, as „Beispiel laden“ does', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1200 })
  await page.goto('/?beispiel')
  await expectExample(page)
  // Loaded exactly once (React StrictMode runs effects twice in development).
  await expect(page.getByText('1 Export, 6 Schemen, 11 PCRs, 0 Diagnosen')).toHaveCount(1)
})

test('?beispiel works with any value and next to other parameters', async ({ page }) => {
  await page.goto('/?quelle=dsag&beispiel=1#oben')
  await expect(exampleMark(page)).toBeVisible()
  await expect(diagram(page)).toBeVisible()
})

test('without ?beispiel the empty start page shows', async ({ page }) => {
  await page.goto('/?quelle=dsag')
  await expectStartPage(page)
})

test('„Neu beginnen“ leads to the empty start page and removes ?beispiel without reloading', async ({ page }) => {
  await page.goto('/?quelle=dsag&beispiel&x=1#oben')
  await expect(exampleMark(page)).toBeVisible()
  // A reload would drop this marker.
  await page.evaluate(() => ((window as unknown as { marker: boolean }).marker = true))

  await resetButton(page).click()
  await resetDialog(page).getByRole('button', { name: 'Neu beginnen' }).click()

  await expectStartPage(page)
  const url = new URL(page.url())
  expect(url.pathname).toBe('/')
  expect(url.search).toBe('?quelle=dsag&x=1')
  expect(url.hash).toBe('#oben')
  expect(await page.evaluate(() => (window as unknown as { marker?: boolean }).marker)).toBe(true)

  await page.reload()
  await expectStartPage(page)
})

test('cancelling „Neu beginnen“ keeps the Beispiel and the address', async ({ page }) => {
  await page.goto('/?beispiel')
  await expect(exampleMark(page)).toBeVisible()
  const before = page.url()

  await resetButton(page).click()
  await resetDialog(page).getByRole('button', { name: 'Abbrechen' }).click()

  await expect(resetDialog(page)).toHaveCount(0)
  await expect(exampleMark(page)).toBeVisible()
  await expect(diagram(page)).toBeVisible()
  expect(page.url()).toBe(before)
})
