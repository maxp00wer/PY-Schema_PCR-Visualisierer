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

test('the realistic export shows plausible counts for all six groups', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'realistic.fixed.txt')

  await expect(page.getByText('1 Export, 6 Schemen, 11 PCRs, 6 Diagnosen')).toBeVisible()
  await expect(group(page, 'Exporte', 1)).toBeVisible()
  await expect(group(page, 'Hauptschemen', 2)).toBeVisible()
  await expect(group(page, 'Schemen', 6)).toBeVisible()
  await expect(group(page, 'PCRs', 11)).toBeVisible()
  await expect(group(page, 'Fehlend', 2)).toBeVisible()
  await expect(group(page, 'Diagnosen', 6)).toBeVisible()
})

test('clicking „Diagnosen“ shows the list in the centre, grouped by kind with Fundstelle and original line', async ({
  page,
}) => {
  await page.goto('/')
  await pickFiles(page, 'realistic.fixed.txt')

  await group(page, 'Diagnosen', 6).getByText('Diagnosen').click()

  const list = page.getByRole('main').getByRole('region', { name: 'Diagnosenliste' })
  await expect(list).toBeVisible()
  const headings = list.getByRole('heading', { level: 3 })
  await expect(headings).toHaveText([
    'Unbekannte Zeile (1)',
    'Unbekannte Operation (1)',
    'Konflikt (1)',
    'Fehlendes Objekt (2)',
    'Nicht geschlossene Klammer (1)',
  ])

  const unknownLine = list.getByRole('list', { name: 'Unbekannte Zeile' }).getByRole('listitem')
  await expect(unknownLine).toHaveCount(1)
  await expect(unknownLine).toContainText('Unbekannte Zeile')
  await expect(unknownLine).toContainText('realistic.fixed.txt:60')
  await expect(unknownLine.locator('code')).toHaveText('*** Listenende ***')
  await expect(unknownLine.locator('code')).toHaveClass(/font-mono/)

  const conflict = list.getByRole('list', { name: 'Konflikt' }).getByRole('listitem')
  await expect(conflict).toContainText('realistic.fixed.txt:38')
  await expect(conflict).toContainText('realistic.fixed.txt:45')
  await expect(conflict.locator('code')).toHaveText('ZR20*/101          ELIMI*    ADDWT/550')

  const missing = list.getByRole('list', { name: 'Fehlendes Objekt' }).getByRole('listitem')
  await expect(missing).toHaveCount(2)
  await expect(missing.nth(0)).toContainText('ZR29')
  await expect(missing.nth(1)).toContainText('ZRUE')
})

test('clicking a single diagnosis in the tree highlights it in the list', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'realistic.fixed.txt')

  await group(page, 'Diagnosen', 6).getByText('Diagnosen').click()
  await group(page, 'Diagnosen', 6).getByRole('treeitem', { name: /realistic\.fixed\.txt:27/ }).click()

  const entry = page
    .getByRole('region', { name: 'Diagnosenliste' })
    .getByRole('list', { name: 'Unbekannte Operation' })
    .getByRole('listitem')
  await expect(entry).toHaveAttribute('aria-current', 'true')
  await expect(entry).toContainText('QQQ99')
})

test('clicking an export shows its metadata', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'realistic.fixed.txt')

  await group(page, 'Exporte', 1).getByText('Exporte').click()
  await group(page, 'Exporte', 1).getByRole('treeitem', { name: /realistic\.fixed\.txt/ }).click()

  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name: 'realistic.fixed.txt' })).toBeVisible()
  const value = (label: string) => details.locator(`dt:text-is("${label}") + dd`)
  await expect(value('Download-Variante')).toHaveCount(0)
  await expect(value('Datum')).toHaveText('15.11.2026')
  await expect(value('Titel')).toHaveText('Schemen und Rechenregeln drucken')
  await expect(value('Gefundene Objekte')).toHaveText('6 Schemen, 11 PCRs')
})

test('the tree can be operated with the keyboard', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'realistic.fixed.txt')
  await expect(group(page, 'Exporte', 1)).toBeVisible()

  // Tab reaches the tree: one tab stop, on the first group.
  await page.getByRole('button', { name: 'Datei hinzufügen' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(group(page, 'Exporte', 1)).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(group(page, 'Schemen', 6)).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await expect(group(page, 'Schemen', 6)).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('ArrowRight')
  const zrab = group(page, 'Schemen', 6).getByRole('treeitem', { name: /ZRAB/ })
  await expect(zrab).toBeFocused()

  await page.keyboard.press('ArrowDown')
  const zrin = group(page, 'Schemen', 6).getByRole('treeitem', { name: /ZRIN/ })
  await expect(zrin).toBeFocused()
  await page.keyboard.press('Enter')
  const details = page.getByRole('complementary', { name: 'Details' })
  await expect(details.getByRole('heading', { name: 'ZRIN' })).toBeVisible()
  await expect(zrin).toHaveAttribute('aria-selected', 'true')

  await page.keyboard.press('ArrowLeft')
  await expect(group(page, 'Schemen', 6)).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(group(page, 'Schemen', 6)).toHaveAttribute('aria-expanded', 'false')

  await page.keyboard.press('End')
  await expect(group(page, 'Diagnosen', 6)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Diagnosenliste' })).toBeVisible()
  await page.keyboard.press('ArrowUp')
  await expect(group(page, 'Fehlend', 2)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(group(page, 'Exporte', 1)).toBeFocused()

  // Only one tree item is in the tab order.
  await expect(tree(page).locator('[tabindex="0"]')).toHaveCount(1)
})

test('the focused tree item shows a visible focus ring', async ({ page }) => {
  await page.goto('/')
  await pickFiles(page, 'realistic.fixed.txt')
  await expect(group(page, 'Exporte', 1)).toBeVisible()

  await page.getByRole('button', { name: 'Datei hinzufügen' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  const shadow = await group(page, 'Exporte', 1).evaluate((el) => getComputedStyle(el).boxShadow)
  expect(shadow).not.toBe('none')
})

test('the app works at 375px width without horizontal overflow and without console errors or network requests', async ({
  page,
}) => {
  const errors: string[] = []
  const external: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (req) => {
    const { hostname } = new URL(req.url())
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') external.push(req.url())
  })
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Datei auswählen' })).toBeVisible()
  await pickFiles(page, 'realistic.fixed.txt')
  await expect(group(page, 'Diagnosen', 6)).toBeVisible()
  await group(page, 'Diagnosen', 6).getByText('Diagnosen').click()
  await expect(page.getByRole('region', { name: 'Diagnosenliste' })).toBeVisible()

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await expect(page.getByRole('button', { name: 'Datei hinzufügen' })).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Neu beginnen' })).toBeInViewport()
  expect(errors).toEqual([])
  expect(external).toEqual([])
})
