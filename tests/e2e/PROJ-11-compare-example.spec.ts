/// <reference lib="dom" />
// DOM types for the DataTransfer built inside the page (drop test) and the contrast check.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

const BASE = 'compare-objects-base.fixed.txt'
const FOREIGN = 'foreign-text.txt'
const TAB = 'tab-variant-6-fields.txt'

const banner = (page: Page) => page.getByRole('banner')
const exampleMark = (page: Page) => page.getByRole('note', { name: 'Beispieldaten' })
const compareButton = (page: Page) => page.getByRole('button', { name: 'Beispiel vergleichen' })
const endButton = (page: Page) => banner(page).getByRole('button', { name: 'Vergleich beenden' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const overview = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const entry = (page: Page, group: 'Schemen' | 'PCRs', name: string) =>
  changes(page).getByRole('list', { name: group }).getByRole('listitem').filter({ hasText: name })
const heading = (page: Page) => page.getByRole('complementary', { name: 'Details' }).getByRole('heading', { level: 2 })
const dialog = (page: Page) => page.getByRole('alertdialog', { name: 'Zu welchem Stand?' })

async function choose(page: Page, button: string, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(names.map(fixture))
}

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

async function openExample(page: Page, width = 1600) {
  await page.setViewportSize({ width, height: width < 768 ? 812 : 1200 })
  await page.goto('/')
  await page.getByRole('main').getByRole('button', { name: 'Beispiel laden' }).click()
  await expect(exampleMark(page)).toBeVisible()
  await expect(heading(page)).toHaveText('ZABR')
}

async function startExampleComparison(page: Page, width = 1600) {
  await openExample(page, width)
  await compareButton(page).click()
  await expect(changes(page)).toBeVisible()
}

/** Back in the Beispiel without Vergleich: „Beispieldaten“, overview with its 6 schemas, offer to compare again. */
async function expectExample(page: Page) {
  await expect(changes(page)).toHaveCount(0)
  await expect(exampleMark(page)).toBeVisible()
  await expect(overview(page).getByRole('treeitem', { name: 'Schemen (6)', exact: true })).toBeVisible()
  await expect(heading(page)).toHaveText('ZABR')
  await expect(compareButton(page)).toBeVisible()
  await expect(endButton(page)).toHaveCount(0)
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

test('„Beispiel vergleichen“ starts the gewöhnlichen Vergleich with geänderten, neuen and entfernten Stellen', async ({
  page,
}) => {
  await openExample(page)
  await expect(compareButton(page)).toBeVisible()

  await compareButton(page).click()

  await expect(changes(page)).toBeVisible()
  await expect(exampleMark(page)).toBeVisible()
  await expect(compareButton(page)).toHaveCount(0)
  // The Vergleichsfassung went through the gewöhnlichen Import without Diagnosen (summary toast of its own).
  await expect(page.getByText('1 Export, 6 Schemen, 11 PCRs, 0 Diagnosen').last()).toBeVisible()
  // A geänderte Schemazeile, a geänderte PCR, a new and a removed object.
  await expect(entry(page, 'Schemen', 'ZAUS')).toHaveText(/~\s*ZAUS\s*geändert/)
  await expect(entry(page, 'PCRs', 'ZA01')).toHaveText(/~\s*ZA01\s*geändert/)
  await expect(entry(page, 'PCRs', 'ZZ04')).toHaveText(/\+\s*ZZ04\s*neu/)
  await expect(entry(page, 'PCRs', 'ZZ03')).toHaveText(/−\s*ZZ03\s*entfernt/)
  // The geänderte Schemazeile is marked in the diagram of the Vergleichsstand.
  await entry(page, 'Schemen', 'ZAUS').getByRole('button').click()
  await expect(node(page, /^003 PRINT/)).toContainText('~geändert')
  await expect(page.getByText('wurde nicht geladen')).toHaveCount(0)
})

test('„Vergleich beenden“ returns to the Beispiel with „Beispieldaten“, also after „Tauschen“', async ({ page }) => {
  await startExampleComparison(page)

  await endButton(page).click()
  await expectExample(page)

  await compareButton(page).click()
  await expect(changes(page)).toBeVisible()
  await changes(page).getByRole('button', { name: 'Tauschen' }).click()
  await expect(entry(page, 'PCRs', 'ZZ03')).toHaveText(/\+\s*ZZ03\s*neu/)
  await expect(exampleMark(page)).toBeVisible()
  await endButton(page).click()
  await expectExample(page)
  // The Beispiel again, not its Vergleichsfassung: ZZ03 is there, ZZ04 is not.
  await overview(page).getByRole('treeitem', { name: /^PCRs/ }).getByText('PCRs').click()
  await expect(overview(page).getByRole('treeitem', { name: /ZZ03$/ })).toBeVisible()
  await expect(overview(page).getByRole('treeitem', { name: /ZZ04$/ })).toHaveCount(0)
})

test('„Beispiel vergleichen“ is not offered on the empty start page or with an own Stand', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1200 })
  await page.goto('/')
  await expect(page.getByRole('main').getByRole('button', { name: 'Beispiel laden' })).toBeVisible()
  await expect(compareButton(page)).toHaveCount(0)

  await drop(page, BASE)
  await expect(heading(page)).toHaveText('ZC00')
  await expect(compareButton(page)).toHaveCount(0)

  // Own files replacing the Beispiel take the offer away too.
  await page.goto('/')
  await page.getByRole('main').getByRole('button', { name: 'Beispiel laden' }).click()
  await expect(compareButton(page)).toBeVisible()
  await drop(page, BASE)
  await expect(heading(page)).toHaveText('ZC00')
  await expect(compareButton(page)).toHaveCount(0)
})

for (const how of ['Datei hinzufügen', 'drop'] as const) {
  test(`an own file during the Beispielvergleich (${how}) replaces both Stände without Zielabfrage`, async ({ page }) => {
    await startExampleComparison(page)

    if (how === 'drop') await drop(page, BASE)
    else await choose(page, how, BASE)

    await expect(dialog(page)).toHaveCount(0)
    await expect(exampleMark(page)).toHaveCount(0)
    await expect(changes(page)).toHaveCount(0)
    await expect(endButton(page)).toHaveCount(0)
    await expect(heading(page)).toHaveText('ZC00')
    await expect(node(page, /^ZC00/)).toBeVisible()
    await expect(page.getByText('1 Export, 4 Schemen, 3 PCRs, 0 Diagnosen')).toBeVisible()
    await expect(overview(page).getByRole('treeitem', { name: /ZABR/ })).toHaveCount(0)
    await expect(compareButton(page)).toHaveCount(0)
  })
}

test('a rejected file during the Beispielvergleich leaves it standing with the usual error message', async ({ page }) => {
  await startExampleComparison(page)

  await choose(page, 'Datei hinzufügen', TAB)
  await expect(page.getByText(`„${TAB}“ wurde nicht geladen`)).toBeVisible()
  await drop(page, FOREIGN)
  await expect(page.getByText(`„${FOREIGN}“ wurde nicht geladen`)).toBeVisible()

  await expect(dialog(page)).toHaveCount(0)
  await expect(exampleMark(page)).toBeVisible()
  await expect(changes(page)).toBeVisible()
  await expect(entry(page, 'PCRs', 'ZZ04')).toHaveText(/\+\s*ZZ04\s*neu/)
})

test('375 px: „Beispiel vergleichen“ is usable by keyboard and fits the page', async ({ page }) => {
  await openExample(page, 375)
  await expect(compareButton(page)).toBeInViewport()
  await compareButton(page).focus()
  await expect(compareButton(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(changes(page)).toBeVisible()
  await expect(exampleMark(page)).toBeInViewport()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`„Beispiel vergleichen“ has WCAG-AA contrast (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await openExample(page)
    expect(await contrastOf(compareButton(page))).toBeGreaterThanOrEqual(4.5)
  })
}
