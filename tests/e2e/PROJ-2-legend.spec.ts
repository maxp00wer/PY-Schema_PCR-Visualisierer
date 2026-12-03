import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const toggle = (page: Page) => diagram(page).getByRole('button', { name: 'Legende' })
const legend = (page: Page) => diagram(page).getByRole('list', { name: 'Legende' })

async function load(page: Page) {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles([fixture('diagram.fixed.txt')])
  await expect(diagram(page)).toBeVisible()
}

test('the Legende sits top right, starts collapsed and opens and closes by click', async ({ page }) => {
  await load(page)

  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(legend(page)).toHaveCount(0)

  // Top right of the diagram.
  const area = (await diagram(page).boundingBox())!
  const button = (await toggle(page).boundingBox())!
  expect(button.x + button.width).toBeGreaterThan(area.x + area.width - 64)
  expect(button.y).toBeLessThan(area.y + 64)

  await toggle(page).click()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  for (const short of ['SCH', 'USC', 'PCR', 'FKT']) {
    await expect(legend(page).getByText(short, { exact: true })).toBeVisible()
  }
  const items = legend(page).getByRole('listitem')
  for (const text of [
    'Hauptschema',
    'Unterschema',
    'Personalrechenregel',
    'Funktion',
    'deaktiviert',
    'unter deaktiviertem Aufruf',
    'Fehlend',
    'Klammer nicht geschlossen',
    'Rekursion',
    'Rahmen',
    'Schleife',
    'Gabelung',
  ]) {
    await expect(items.filter({ hasText: text }).first()).toBeVisible()
  }

  await toggle(page).click()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(legend(page)).toHaveCount(0)
})

test('the Legende opens and closes by keyboard', async ({ page }) => {
  await load(page)

  await toggle(page).focus()
  await page.keyboard.press('Enter')
  await expect(legend(page)).toBeVisible()
  await page.keyboard.press('Space')
  await expect(legend(page)).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(legend(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(legend(page)).toHaveCount(0)
  await expect(toggle(page)).toBeFocused()
})
