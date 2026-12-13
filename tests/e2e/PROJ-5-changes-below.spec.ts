import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

/** Loads the pair `compare-below-*`: the diagram shows the Hauptschema ZB00 of the Vergleichsstand. */
async function startComparison(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', 'compare-below-base.fixed.txt')
  await choose(page, 'Vergleichen mit …', 'compare-below-compare.fixed.txt')
  await expect(page.getByRole('region', { name: 'Änderungsliste' })).toBeVisible()
  await expect(node(page, /^ZB00/)).toBeVisible()
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, name: string | RegExp) => diagram(page).getByRole('group', { name })
const hint = (locator: Locator) => locator.locator('[data-changes-below]')

test('zugeklappte Aufrufe with an Abweichung below show „Änderungen darunter“, nicht vergleichbare not', async ({
  page,
}) => {
  await startComparison(page)

  for (const line of [/^002 COPY\s+ZB10/, /^003 PIT\s+ZBP1/, /^004 PIT\s+ZBP4/, /^005 COPY\s+ZB20/, /^007 PIT\s+ZBP6/]) {
    await expect(node(page, line)).toContainText('Änderungen darunter')
    await expect(node(page, line)).toHaveAccessibleName(/ Änderungen darunter$/)
  }
  // ZB30 is only resolved in the Vergleichsstand (nicht vergleichbar); WPBP calls nothing.
  await expect(hint(node(page, /^006 COPY\s+ZB30/))).toHaveCount(0)
  await expect(hint(node(page, /^008 WPBP/))).toHaveCount(0)
  // The calling lines themselves are not geändert.
  await expect(node(page, /^002 COPY/).locator('[data-change]')).toHaveCount(0)
})

test('after Aufklappen two COPY levels the geänderte Zeile is marked', async ({ page }) => {
  await startComparison(page)

  await node(page, /^002 COPY\s+ZB10/).getByRole('button', { name: 'ZB10 aufklappen' }).click()
  await expect(hint(node(page, /^002 COPY\s+ZB10/))).toHaveCount(0)
  await expect(node(page, /^002 COPY\s+ZB11/)).toContainText('Änderungen darunter')

  await node(page, /^002 COPY\s+ZB11/).getByRole('button', { name: 'ZB11 aufklappen' }).click()
  await expect(hint(node(page, /^002 COPY\s+ZB11/))).toHaveCount(0)
  await expect(node(page, /^001 PRINT\s+NP\s+RT/)).toContainText('~geändert')
})

test('the hint follows a PCY-Kette down to the geänderte PCR', async ({ page }) => {
  await startComparison(page)

  await node(page, /^003 PIT\s+ZBP1/).getByRole('button', { name: 'ZBP1 aufklappen' }).click()
  await expect(node(page, /^ZBP2/)).toHaveAccessibleName('ZBP2\nÄnderungen darunter')
  await node(page, /^ZBP2/).getByRole('button', { name: 'ZBP2 aufklappen' }).click()
  await expect(hint(node(page, /^ZBP2/))).toHaveCount(0)
  await expect(node(page, /^ZBP3/)).toHaveAccessibleName('ZBP3\ngeändert')
})

test('a recursive call carries no hint', async ({ page }) => {
  await startComparison(page)

  await node(page, /^005 COPY\s+ZB20/).getByRole('button', { name: 'ZB20 aufklappen' }).click()
  await expect(node(page, /^001 COPY\s+ZB21/)).toContainText('Änderungen darunter')
  await node(page, /^001 COPY\s+ZB21/).getByRole('button', { name: 'ZB21 aufklappen' }).click()
  await expect(node(page, /^002 COPY\s+ZB20/)).toContainText('Rekursion')
  await expect(hint(node(page, /^002 COPY\s+ZB20/))).toHaveCount(0)
})

test('the hint is reachable by keyboard and explained in the legend', async ({ page }) => {
  await startComparison(page)

  await page.getByRole('region', { name: 'Änderungsliste' }).getByRole('button').first().focus()
  await expect
    .poll(async () => {
      await page.keyboard.press('Tab')
      return node(page, /^ZB00/).evaluate((el) => el === document.activeElement)
    })
    .toBe(true)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  const copy = node(page, /^002 COPY\s+ZB10/)
  await expect(copy).toBeFocused()
  await expect(copy).toHaveAccessibleName(/Änderungen darunter$/)

  await diagram(page).getByRole('button', { name: 'Legende' }).click()
  const legend = diagram(page).getByRole('list', { name: 'Legende' })
  await expect(legend.getByText('Änderungen darunter')).toBeVisible()
})

for (const scheme of ['light', 'dark'] as const) {
  test(`„Änderungen darunter“ has WCAG-AA contrast (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await startComparison(page)
    const text = hint(node(page, /^002 COPY\s+ZB10/))
    const ratio = await text.evaluate((el) => {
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
      while (background && rgba(getComputedStyle(background).backgroundColor)[3] === 0)
        background = background.parentElement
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
    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })
}
