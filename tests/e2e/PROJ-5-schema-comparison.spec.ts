import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

/** Ausgangsstand and Vergleichsstand of the Schema-Gegenüberstellung (`ZS00` with every kind of change, `ZS10` nur Text). */
async function startComparison(page: Page) {
  await page.goto('/')
  await choose(page, 'Datei auswählen', 'compare-schema-base.fixed.txt')
  await choose(page, 'Vergleichen mit …', 'compare-schema-compare.fixed.txt')
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const schemaEntry = (page: Page, name: string) =>
  changes(page).getByRole('list', { name: 'Schemen' }).getByRole('listitem').filter({ hasText: name })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const juxtaposition = (page: Page) => details(page).getByRole('region', { name: 'Gegenüberstellung' })
/** The two-column table (wide) resp. the one-column list (narrow). */
const table = (page: Page) => juxtaposition(page).getByRole('table')
const column = (page: Page) => juxtaposition(page).getByRole('list', { name: 'Schemazeilen' })

async function openZS00(page: Page) {
  await schemaEntry(page, 'ZS00').getByRole('button').click()
  await expect(juxtaposition(page)).toBeVisible()
}

/** WCAG contrast ratio of the text colour of `element` against the first opaque background behind it. */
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

test('the Änderungsliste shows Zahlen per Schema and „nur Text“', async ({ page }) => {
  await startComparison(page)

  await expect(schemaEntry(page, 'ZS00')).toHaveText(/~\s*ZS00\s*geändert\s*4 geändert · 2 neu · 4 entfernt/)
  await expect(schemaEntry(page, 'ZS10')).toHaveText(/~\s*ZS10\s*nur Text\s*1 geändert/)
})

test('a click on a geändertes Schema makes it the Diagrammwurzel and shows the Gegenüberstellung', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startComparison(page)

  await schemaEntry(page, 'ZS10').getByRole('button').click()

  await expect(diagram(page).getByRole('group', { name: /^ZS10/ })).toBeVisible()
  await expect(juxtaposition(page).getByRole('heading', { name: /ZS10/ })).toBeVisible()
  await expect(juxtaposition(page).getByText('Ausgangsstand: ZS10')).toBeVisible()
  await expect(juxtaposition(page).getByText('Vergleichsstand: ZS10')).toBeVisible()
  await expect(juxtaposition(page).getByText('1 Abweichung', { exact: true })).toBeVisible()
  await expect(schemaEntry(page, 'ZS10').getByRole('button')).toHaveAttribute('aria-current', 'true')

  await openZS00(page)
  await expect(diagram(page).getByRole('group', { name: /^ZS00/ })).toBeVisible()
  await expect(juxtaposition(page).getByText('10 Abweichungen', { exact: true })).toBeVisible()
})

test('wide: two columns Ausgangsstand | Vergleichsstand with highlighted fields and Kennzeichen as text', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startComparison(page)
  await openZS00(page)

  await expect(table(page)).toBeVisible()
  await expect(column(page)).toBeHidden()
  await expect(table(page).getByRole('columnheader', { name: 'Ausgangsstand' })).toBeVisible()
  await expect(table(page).getByRole('columnheader', { name: 'Vergleichsstand' })).toBeVisible()

  // Geändert (same Funktion): both sides in one row, the abweichendes Feld highlighted and named.
  const print = table(page).getByRole('row').filter({ hasText: 'PRINT' })
  await expect(print).toHaveCount(1)
  await expect(print.getByRole('cell').first()).toHaveText(/^~\s*geändert$/)
  await expect(print.locator('mark')).toHaveText(['IT', 'RT'])
  await expect(print.getByText('abweichend: Par2')).toBeVisible()

  // Another Funktion: entfernt plus neu, each in its own row with an empty other side.
  await expect(table(page).getByRole('row').filter({ hasText: 'GON' }).getByRole('cell').first()).toHaveText(/^−\s*entfernt$/)
  await expect(table(page).getByRole('row').filter({ hasText: 'RAB' }).getByRole('cell').first()).toHaveText(/^\+\s*neu$/)

  // Kennzeichen as text.
  await expect(table(page).getByRole('row').filter({ hasText: 'ZLIM' }).getByText('nur Text')).toBeVisible()
  await expect(table(page).getByRole('row').filter({ hasText: 'CHECK' }).getByText('deaktiviert')).toBeVisible()
  await expect(table(page).getByRole('row').filter({ hasText: 'OPT' }).getByText('aktiviert', { exact: true })).toBeVisible()

  // Zeilennummern of both sides stay visible, also for renumbered lines.
  const p0002 = table(page).getByRole('row').filter({ hasText: 'P0002' })
  await expect(p0002.getByRole('cell', { name: '015', exact: true })).toBeVisible()
  await expect(p0002.getByRole('cell', { name: '016', exact: true })).toBeVisible()
})

test('„n unveränderte Zeilen“ is summarized and opens with the mouse and the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startComparison(page)
  await openZS00(page)

  const summary = table(page).getByRole('button', { name: '4 unveränderte Zeilen (018–021)' })
  await expect(summary).toHaveAttribute('aria-expanded', 'false')
  await expect(table(page).getByRole('row').filter({ hasText: 'P0014' })).toHaveCount(0)
  await summary.click()
  await expect(table(page).getByRole('row').filter({ hasText: 'P0014' })).toBeVisible()
  await expect(summary).toHaveAttribute('aria-expanded', 'true')

  // Keyboard, in the narrow layout (same state of the summary is not required: fresh view).
  await page.setViewportSize({ width: 375, height: 800 })
  await schemaEntry(page, 'ZS10').getByRole('button').click()
  await openZS00(page)
  const narrow = column(page).getByRole('button', { name: '4 unveränderte Zeilen (018–021)' })
  await expect(narrow).toHaveAttribute('aria-expanded', 'false')
  await narrow.focus()
  await page.keyboard.press('Enter')
  await expect(narrow).toHaveAttribute('aria-expanded', 'true')
  await expect(column(page).getByRole('listitem').filter({ hasText: 'P0014' })).toBeVisible()
})

test('375 px: one column with − / + and vorher/nachher, without horizontal overflow of the page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await startComparison(page)
  await openZS00(page)

  await expect(column(page)).toBeVisible()
  await expect(table(page)).toBeHidden()

  const removed = column(page).getByRole('listitem').filter({ hasText: 'GON' })
  await expect(removed).toContainText('−')
  await expect(removed.getByText('entfernt')).toBeAttached()
  await expect(removed.locator('del')).toContainText('GON')
  const added = column(page).getByRole('listitem').filter({ hasText: 'RAB' })
  await expect(added).toContainText('+')
  await expect(added.getByText('neu', { exact: true })).toBeAttached()

  const print = column(page).getByRole('listitem').filter({ hasText: 'PRINT' })
  await expect(print.getByText('vorher')).toBeVisible()
  await expect(print.getByText('nachher')).toBeVisible()
  await expect(print.locator('mark')).toHaveText(['IT', 'RT'])
  await expect(print.getByText('abweichend: Par2')).toBeVisible()

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`marks and Kennzeichen have WCAG-AA contrast (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width: 1440, height: 900 })
    await startComparison(page)
    await openZS00(page)

    const samples = [
      table(page).getByRole('row').filter({ hasText: 'PRINT' }).locator('mark').first(),
      table(page).getByRole('row').filter({ hasText: 'PRINT' }).getByText('abweichend: Par2'),
      table(page).getByRole('row').filter({ hasText: 'ZLIM' }).getByText('nur Text'),
      table(page).getByRole('row').filter({ hasText: 'GON' }).getByText('GON'),
      table(page).getByRole('row').filter({ hasText: 'RAB' }).getByText('RAB'),
      schemaEntry(page, 'ZS00').getByText('4 geändert · 2 neu · 4 entfernt'),
    ]
    for (const sample of samples) expect(await contrastOf(sample)).toBeGreaterThanOrEqual(4.5)
  })
}
