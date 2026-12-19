import { expect, test, type Locator, type Page } from '@playwright/test'

const banner = (page: Page) => page.getByRole('banner')
const loadButton = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Beispiel laden' })
const exampleMark = (page: Page) => page.getByRole('note', { name: 'Beispieldaten' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const pcrView = (page: Page) => details(page).getByRole('tree', { name: 'PCR-Ansicht' })
const searchBox = (page: Page) => banner(page).getByRole('combobox', { name: 'Suche' })
const results = (page: Page) => page.getByRole('listbox', { name: 'Suchtreffer' })
const group = (label: string, count: number) => (page: Page) =>
  overview(page).getByRole('treeitem', { name: `${label} (${count})`, exact: true })

async function loadExample(page: Page) {
  await page.goto('/')
  await loadButton(page).click()
  await expect(diagram(page)).toBeVisible()
}

function contrastOf(element: Locator): Promise<number> {
  return element.evaluate((el) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    const rgba = (color: string) => {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      return [...context.getImageData(0, 0, 1, 1).data]
    }
    let background: Element | null = el
    while (background && rgba(getComputedStyle(background).backgroundColor)[3] === 0) background = background.parentElement
    const luminance = (color: string) => {
      const [r, g, b] = rgba(color).map((v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const fg = luminance(getComputedStyle(el).color)
    const bg = luminance(getComputedStyle(background ?? document.body).backgroundColor)
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
  })
}

test('the empty start page offers „Beispiel laden“ and stays empty without a click', async ({ page }) => {
  await page.goto('/')
  await expect(loadButton(page)).toBeVisible()
  await expect(page.getByText('RPDASC00-Export hierher ziehen')).toBeVisible()
  await expect(page.getByText('Noch keine Datei geladen.')).toBeVisible()
  await expect(exampleMark(page)).toHaveCount(0)
  await expect(diagram(page)).toHaveCount(0)
})

test('„Beispiel laden“ shows the diagram of the Hauptschema with exactly one Unterschema expanded and „Beispieldaten“', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1200 })
  const requests: string[] = []
  await page.goto('/')
  page.on('request', (request) => requests.push(request.url()))
  await loadButton(page).click()

  await expect(diagram(page)).toBeVisible()
  await expect(heading(page)).toHaveText('ZABR')
  await expect(exampleMark(page)).toBeVisible()
  await expect(exampleMark(page)).toContainText('Beispieldaten')
  // Exactly one Unterschema is expanded: the Bruttofindung ZBRU; the other calls of the Hauptschema stay collapsed.
  await expect(node(page, /^006 COPY/).getByRole('button', { name: 'ZBRU zuklappen' })).toHaveAttribute('aria-expanded', 'true')
  await expect(node(page, /^002 PIT.*Grundgehalt bewerten/)).toBeVisible()
  await expect(diagram(page).getByRole('button', { name: /^Z\w+ zuklappen$/ })).toHaveCount(1)
  for (const name of ['ZINI', 'ZNET', 'ZAUS'])
    await expect(diagram(page).getByRole('button', { name: `${name} aufklappen` })).toHaveAttribute('aria-expanded', 'false')
  // The Beispiel is embedded in the build: loading it requests nothing but the fonts the diagram uses.
  expect(requests.filter((url) => !url.endsWith('.woff2'))).toEqual([])
})

test('the Beispiel runs through the gewöhnlichen Import without Diagnosen and without error messages', async ({ page }) => {
  await loadExample(page)
  await expect(page.getByText('1 Export, 6 Schemen, 11 PCRs, 0 Diagnosen')).toBeVisible()
  await expect(group('Hauptschemen', 1)(page)).toBeVisible()
  await expect(group('Schemen', 6)(page)).toBeVisible()
  await expect(group('PCRs', 11)(page)).toBeVisible()
  await expect(group('Fehlend', 0)(page)).toBeVisible()
  await expect(group('Diagnosen', 0)(page)).toBeVisible()
  await expect(page.getByText('wurde nicht geladen')).toHaveCount(0)
})

test('the Beispiel shows a deactivated Schemazeile, a Lohnart with several Fundstellen and a PCR with Verzweigungen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1200 })
  await loadExample(page)

  const deactivated = node(page, /^009 PRINT/)
  await expect(deactivated.getByText('deaktiviert', { exact: true })).toBeVisible()

  await searchBox(page).fill('M100')
  await results(page).getByRole('option', { name: 'LA M100' }).click()
  await expect(heading(page)).toHaveText('M100')
  const processed = details(page).getByRole('list', { name: 'Verarbeitet', exact: true })
  await expect(processed.getByRole('button', { name: /^PCR / })).toHaveCount(4)

  const pcrs = overview(page).getByRole('treeitem', { name: /^PCRs/ })
  await pcrs.getByText('PCRs').click()
  await overview(page).getByRole('treeitem', { name: /ZB01$/ }).click()
  await expect(heading(page)).toHaveText('ZB01')
  // Fall `2` decides with AMT?0 and has the Unterfälle `2 *` and `2 <`.
  await expect(pcrView(page).getByRole('treeitem', { name: /^= 2 ◆AMT \?0/ })).toBeVisible()
  await expect(pcrView(page).getByRole('treeitem', { name: /^= < ADDWT M990/ })).toBeVisible()
})

test('375 px: „Beispiel laden“ and „Beispieldaten“ are usable by keyboard and fit the page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  await expect(loadButton(page)).toBeInViewport()
  await loadButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(diagram(page)).toBeVisible()
  await expect(exampleMark(page)).toBeInViewport()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`„Beispiel laden“ and „Beispieldaten“ have WCAG-AA contrast (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/')
    expect(await contrastOf(loadButton(page))).toBeGreaterThanOrEqual(4.5)
    await loadButton(page).click()
    expect(await contrastOf(exampleMark(page).getByText('Beispieldaten', { exact: true }))).toBeGreaterThanOrEqual(4.5)
  })
}
