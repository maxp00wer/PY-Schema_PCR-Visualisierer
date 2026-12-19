import { expect, test, type Locator, type Page } from '@playwright/test'

const main = (page: Page) => page.getByRole('main')
const guideToggle = (page: Page) => main(page).getByText('Wie erzeuge ich den Export?', { exact: true })
const feedbackLink = (page: Page) => main(page).getByRole('link', { name: 'schema-lupe@gmx.de' })
const exportPath = (page: Page) => main(page).getByText('Liste → Exportieren → Lokale Datei → unkonvertiert')
const guideBody = (page: Page) => main(page).getByRole('group', { name: 'Wie erzeuge ich den Export?' })

test('„Wie erzeuge ich den Export?“ is collapsed at first and names RPDASC00, Unterschemen, Rechenregeln and the export path when expanded', async ({
  page,
}) => {
  await page.goto('/')
  await expect(guideToggle(page)).toBeVisible()
  await expect(main(page).getByText('Liste → Exportieren → Lokale Datei → unkonvertiert')).toBeHidden()

  await guideToggle(page).click()
  await expect(exportPath(page)).toBeVisible()
  await expect(guideBody(page)).toContainText('RPDASC00')
  await expect(guideBody(page)).toContainText('Unterschemen')
  await expect(guideBody(page)).toContainText('Rechenregeln')

  await guideToggle(page).click()
  await expect(main(page).getByText('Liste → Exportieren → Lokale Datei → unkonvertiert')).toBeHidden()
})

test('the start page names schema-lupe@gmx.de for Rückmeldungen as a selectable mailto link and asks not to send Kundenexporte', async ({
  page,
}) => {
  await page.goto('/')
  await expect(main(page).getByText(/Rückmeldungen.*schema-lupe@gmx\.de.*keine Kundenexporte/)).toBeVisible()
  await expect(feedbackLink(page)).toHaveAttribute('href', 'mailto:schema-lupe@gmx.de')

  const selected = await feedbackLink(page).evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const selection = window.getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
    return { text: selection.toString(), userSelect: getComputedStyle(el).userSelect }
  })
  expect(selected.text).toBe('schema-lupe@gmx.de')
  expect(selected.userSelect).not.toBe('none')
})

test('export guide and feedback link are keyboard-operable: Enter and Space toggle the section, Tab reaches the link', async ({
  page,
}) => {
  await page.goto('/')
  await main(page).getByRole('button', { name: 'Beispiel laden' }).focus()
  await page.keyboard.press('Tab')
  await expect(guideToggle(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(exportPath(page)).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(exportPath(page)).toBeHidden()
  await page.keyboard.press('Space')
  await expect(exportPath(page)).toBeVisible()
  await page.keyboard.press('Space')
  await expect(exportPath(page)).toBeHidden()
  await page.keyboard.press('Tab')
  await expect(feedbackLink(page)).toBeFocused()
})

test('375 px: export guide and feedback sentence fit the page without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  await guideToggle(page).click()
  await expect(exportPath(page)).toBeVisible()
  for (const element of [guideToggle(page), exportPath(page), feedbackLink(page)]) {
    const box = (await element.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(375)
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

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

for (const scheme of ['light', 'dark'] as const) {
  test(`export guide and feedback sentence have WCAG-AA contrast (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/')
    await guideToggle(page).click()
    const items = guideBody(page).getByRole('listitem')
    await expect(items).toHaveCount(4)
    for (const element of [guideToggle(page), exportPath(page), ...(await items.all()), feedbackLink(page), feedbackLink(page).locator('..')])
      expect(await contrastOf(element)).toBeGreaterThanOrEqual(4.5)
  })
}
