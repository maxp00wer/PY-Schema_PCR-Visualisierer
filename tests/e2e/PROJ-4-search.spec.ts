import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function load(page: Page, width = 1600) {
  await page.setViewportSize({ width, height: 1000 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('xref-search.fixed.txt'))
  await expect(diagram(page)).toBeVisible()
}

const searchBox = (page: Page) => page.getByRole('banner').getByRole('combobox', { name: 'Suche' })
const results = (page: Page) => page.getByRole('listbox', { name: 'Suchtreffer' })
const option = (page: Page, name: string | RegExp) => results(page).getByRole('option', { name })
const group = (page: Page, name: string) => results(page).getByRole('group', { name })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const back = (page: Page) => details(page).getByRole('button', { name: 'Zurück' })

async function find(page: Page, text: string) {
  await searchBox(page).fill(text)
}

test('the search is disabled without a Stand', async ({ page }) => {
  await page.goto('/')
  await expect(searchBox(page)).toBeDisabled()
  await page.keyboard.press('Control+k')
  await expect(searchBox(page)).not.toBeFocused()
})

test('/ and Strg+K focus the search; / inside an input stays a character', async ({ page }) => {
  await load(page)
  await page.locator('body').click({ position: { x: 5, y: 500 } })
  await page.keyboard.press('/')
  await expect(searchBox(page)).toBeFocused()
  await expect(searchBox(page)).toHaveValue('')

  await page.keyboard.type('/101')
  await expect(searchBox(page)).toHaveValue('/101')

  await overview(page).getByRole('treeitem').first().focus()
  await page.keyboard.press('Control+k')
  await expect(searchBox(page)).toBeFocused()
})

test('finds without slash and case, by Schematext, grouped with badges; „fehlt“ and „Keine Treffer“', async ({ page }) => {
  await load(page)
  await find(page, '101')
  await expect(group(page, 'Lohnarten').getByRole('option')).toHaveCount(1)
  await expect(group(page, 'Lohnarten').getByRole('option', { name: 'LA /101' })).toBeVisible()
  await expect(group(page, 'Lohnarten').getByTitle('Lohnart')).toHaveText('LA')

  await find(page, 'addwt')
  await expect(group(page, 'Operationen').getByRole('option', { name: 'OP ADDWT' })).toBeVisible()
  await expect(group(page, 'Operationen').getByTitle('Operation', { exact: true })).toHaveText('OP')

  await find(page, 'brutto')
  await expect(group(page, 'Schemen').getByRole('option')).toHaveCount(1)
  await expect(option(page, /ZX10/)).toContainText('Bruttofindung')
  await expect(option(page, /ZX10/).getByTitle('Unterschema')).toHaveText('USC')

  await find(page, '1')
  await expect(results(page).getByRole('group')).toHaveText([/^Schemen/, /^PCRs/, /^Lohnarten/])

  await find(page, 'zxpf')
  await expect(option(page, /ZXPF/)).toContainText('fehlt')

  await find(page, 'nichtda')
  await expect(page.getByRole('banner')).toContainText('Keine Treffer')
  await expect(results(page)).toHaveCount(0)
})

test('„+ N weitere“ shows the whole group, by mouse and by keyboard', async ({ page }) => {
  await load(page)
  await find(page, '/1')
  const wageTypes = group(page, 'Lohnarten')
  await expect(wageTypes.getByRole('option', { name: /^LA/ })).toHaveCount(8)
  await wageTypes.getByRole('option', { name: '+ 2 weitere' }).click()
  await expect(wageTypes.getByRole('option', { name: /^LA/ })).toHaveCount(10)
  await expect(wageTypes.getByRole('option', { name: /weitere/ })).toHaveCount(0)
  await expect(searchBox(page)).toBeFocused()

  await find(page, '/10')
  await expect(wageTypes.getByRole('option', { name: /^LA/ })).toHaveCount(8)
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown')
  await expect(wageTypes.getByRole('option', { name: '+ 1 weitere' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(wageTypes.getByRole('option', { name: /^LA/ })).toHaveCount(9)
  await expect(option(page, 'LA /109')).toHaveAttribute('aria-selected', 'true')
})

test('↑/↓, Enter and Esc work the hit list as a combobox', async ({ page }) => {
  await load(page)
  await page.keyboard.press('Control+k')
  await page.keyboard.type('zx')
  await expect(searchBox(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(option(page, /ZX00/)).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  await expect(option(page, /ZX30/)).toHaveAttribute('aria-selected', 'true')

  await page.keyboard.press('Escape')
  await expect(results(page)).toHaveCount(0)
  await expect(searchBox(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(searchBox(page)).toBeFocused()
  await expect(searchBox(page)).toHaveValue('zx')

  await page.keyboard.press('ArrowDown')
  await expect(option(page, /ZX00/)).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZX30')
  await expect(results(page)).toHaveCount(0)
})

test('a schema or PCR hit becomes Diagrammwurzel and is marked in the overview; the Verlauf is empty', async ({ page }) => {
  await load(page)
  // Build a Verlauf first: PCR from the overview, then a jump to a Lohnart.
  await page.keyboard.press('Control+k')
  await page.keyboard.type('zxp1')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZXP1')
  await expect(node(page, /^ZXP1/)).toBeVisible()
  await expect(overview(page).getByRole('treeitem', { name: /^PCRs/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(overview(page).getByRole('treeitem', { selected: true })).toHaveAccessibleName(/ZXP1/)

  await details(page).getByRole('tree', { name: 'PCR-Ansicht' }).getByRole('button', { name: '/101', exact: true }).first().click()
  await expect(heading(page)).toHaveText('/101')
  await expect(back(page)).toBeVisible()

  await find(page, 'zx10')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZX10')
  await expect(node(page, /^ZX10/)).toBeVisible()
  await expect(node(page, /^ZXP1/)).toHaveCount(0)
  await expect(overview(page).getByRole('treeitem', { name: /^Schemen/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(overview(page).getByRole('treeitem', { selected: true }).first()).toHaveAccessibleName(/ZX10/)
  await expect(back(page)).toHaveCount(0)
})

test('a Lohnart or Operation hit only changes the detail column; a missing object shows its detail and is marked in the overview', async ({ page }) => {
  await load(page)
  const diagramGroups = await diagram(page).getByRole('group').allInnerTexts()

  await find(page, '101')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('/101')
  await expect(details(page)).toContainText('Verarbeitet')
  expect(await diagram(page).getByRole('group').allInnerTexts()).toEqual(diagramGroups)

  await find(page, 'QQQ')
  await option(page, /QQQ77/).click()
  await expect(heading(page)).toHaveText('QQQ77')
  await expect(details(page)).toContainText('unbekannte Operation')
  expect(await diagram(page).getByRole('group').allInnerTexts()).toEqual(diagramGroups)

  await find(page, 'zxpf')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('ZXPF')
  await expect(details(page)).toContainText('Fehlt im Stand')
  expect(await diagram(page).getByRole('group').allInnerTexts()).toEqual(diagramGroups)
  // The overview opens its group „Fehlend“ and marks the entry, as for schema and PCR hits.
  await expect(overview(page).getByRole('treeitem', { name: /^Fehlend/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(overview(page).getByRole('treeitem', { selected: true })).toHaveAccessibleName(/ZXPF/)
})

test('„Neu beginnen“ empties and disables the search', async ({ page }) => {
  await load(page)
  await find(page, 'zx')
  await page.getByRole('button', { name: 'Neu beginnen' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Neu beginnen' }).click()
  await expect(searchBox(page)).toBeDisabled()
  await expect(searchBox(page)).toHaveValue('')

  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(fixture('xref-search.fixed.txt'))
  await expect(searchBox(page)).toBeEnabled()
  await expect(searchBox(page)).toHaveValue('')
})

test('in a narrow window a magnifier button opens the search over the full width', async ({ page }) => {
  await load(page, 500)
  await expect(searchBox(page)).toBeHidden()
  await page.getByRole('banner').getByRole('button', { name: 'Suche öffnen' }).click()
  await expect(searchBox(page)).toBeVisible()
  await expect(searchBox(page)).toBeFocused()
  const box = (await searchBox(page).boundingBox())!
  expect(box.width).toBeGreaterThan(400)

  await page.keyboard.type('101')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('/101')
  await expect(searchBox(page)).toBeHidden()

  await page.keyboard.press('Control+k')
  await expect(searchBox(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(searchBox(page)).toBeHidden()
})
