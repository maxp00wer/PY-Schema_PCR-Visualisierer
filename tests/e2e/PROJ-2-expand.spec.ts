import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function pickFiles(page: Page, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Datei auswählen' }).click()
  await (await chooser).setFiles(names.map(fixture))
}

const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const tree = (page: Page) => page.getByRole('tree', { name: 'Übersicht' })
const box = async (locator: Locator) => (await locator.boundingBox())!

async function load(page: Page, name = 'diagram.fixed.txt') {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await pickFiles(page, name)
  await expect(diagram(page)).toBeVisible()
}

const firstCopy = (page: Page) => node(page, /^005 COPY/)
const secondCopy = (page: Page) => node(page, /^014 COPY/)
const zd10Lines = (page: Page) => node(page, /^002 WPBP/)

test('a Schema-Aufruf expands and collapses via its arrow; the node stays in place, a click on the node does not expand', async ({
  page,
}) => {
  await load(page)

  // Calling lines carry the USC badge at the target and an arrow, other lines do not.
  await expect(firstCopy(page).getByText('USC', { exact: true })).toBeVisible()
  await expect(node(page, /^007 PRINT/).getByRole('button')).toHaveCount(0)
  await expect(zd10Lines(page)).toHaveCount(0)

  // A click on the node itself does not expand.
  const text = await box(firstCopy(page).locator('code'))
  await page.mouse.click(text.x + text.width / 2, text.y + text.height / 2)
  await expect(zd10Lines(page)).toHaveCount(0)

  const arrow = firstCopy(page).getByRole('button', { name: 'ZD10 aufklappen' })
  await expect(arrow).toHaveAttribute('aria-expanded', 'false')
  const before = await box(firstCopy(page))
  const above = await box(node(page, /^001 COM.*synthetisches Hauptschema/))
  await arrow.click()

  const lines = zd10Lines(page)
  await expect(lines).toBeVisible()
  await expect(firstCopy(page).getByRole('button', { name: 'ZD10 zuklappen' })).toHaveAttribute('aria-expanded', 'true')
  // Indented directly below the call; the call and everything above keep their place on screen.
  const after = await box(firstCopy(page))
  expect(after.x).toBeCloseTo(before.x, 0)
  expect(after.y).toBeCloseTo(before.y, 0)
  const above2 = await box(node(page, /^001 COM.*synthetisches Hauptschema/))
  expect(above2.y).toBeCloseTo(above.y, 0)
  const child = await box(lines)
  expect(child.x).toBeGreaterThan(after.x)
  expect(child.y).toBeGreaterThan(after.y + after.height)

  await firstCopy(page).getByRole('button', { name: 'ZD10 zuklappen' }).click()
  await expect(zd10Lines(page)).toHaveCount(0)
})

test('an Unterschema called at two places expands independently at each place', async ({ page }) => {
  await load(page)

  await firstCopy(page).getByRole('button', { name: 'ZD10 aufklappen' }).click()
  await secondCopy(page).getByRole('button', { name: 'ZD10 aufklappen' }).click()
  await expect(zd10Lines(page)).toHaveCount(2)

  await firstCopy(page).getByRole('button', { name: 'ZD10 zuklappen' }).click()
  await expect(zd10Lines(page)).toHaveCount(1)
  // The remaining occurrence is the one in the Nein-Pfad, right of the call at 005.
  expect((await box(zd10Lines(page))).x).toBeGreaterThan((await box(secondCopy(page))).x)
})

test('deactivated, missing and recursive calls are shown with text, symbol or badge, not by colour alone', async ({ page }) => {
  await load(page)

  // Deactivated call: still expandable, everything below it marked as under a deactivated call.
  const deactivated = node(page, /^023 COPY/)
  await expect(deactivated).toHaveAttribute('title', /deaktiviert/)
  await expect(deactivated.getByText('deaktiviert', { exact: true })).toBeVisible()
  await deactivated.getByRole('button', { name: 'ZD20 aufklappen' }).click()
  const below = node(page, /^002 PIT\s+ZDP4/)
  await expect(below).toBeVisible()
  await expect(below).toHaveAttribute('title', /unter deaktiviertem Aufruf/)
  // A symbol, not only the muted colour; the comment below the call carries it too.
  const underDeactivated = 'unter deaktiviertem Aufruf'
  await expect(below.getByTitle(underDeactivated, { exact: true })).toBeVisible()
  await expect(node(page, /^001 COM.*Nur deaktiviert/).getByTitle(underDeactivated, { exact: true })).toBeVisible()

  // Missing Unterschema: warning symbol and text, no arrow.
  const missing = node(page, /^024 COPY/)
  // Exact: the line's own text „Fehlendes Unterschema“ must not count as the marker.
  await expect(missing.getByText('Fehlend', { exact: true })).toBeVisible()
  await expect(missing.getByRole('button')).toHaveCount(0)

  // Recursion over several levels: ZDR0 → ZDR1 → ZDR2 → ZDR1.
  await load(page, 'diagram-recursion.fixed.txt')
  await node(page, /^002 COPY\s+ZDR1/).getByRole('button', { name: 'ZDR1 aufklappen' }).click()
  await node(page, /^001 COPY\s+ZDR2/).getByRole('button', { name: 'ZDR2 aufklappen' }).click()
  const recursive = node(page, /^002 COPY\s+ZDR1.*Zurueck/)
  await expect(recursive.getByText('Rekursion', { exact: true })).toBeVisible()
  await expect(recursive.getByRole('button')).toHaveCount(0)
})

test('the Klappzustand survives switching the root and back; „Neu beginnen“ clears it', async ({ page }) => {
  await load(page)
  await firstCopy(page).getByRole('button', { name: 'ZD10 aufklappen' }).click()
  await expect(zd10Lines(page)).toHaveCount(1)

  await tree(page).getByRole('treeitem', { name: 'Schemen (4)', exact: true }).getByText('Schemen').click()
  await tree(page).getByRole('treeitem', { name: /ZD10/ }).click()
  await expect(node(page, /^ZD10/)).toBeVisible()
  await tree(page).getByRole('treeitem', { name: /ZD00/ }).first().click()
  await expect(node(page, /^ZD00/)).toBeVisible()
  await expect(zd10Lines(page)).toHaveCount(1)
  await expect(firstCopy(page).getByRole('button', { name: 'ZD10 zuklappen' })).toBeVisible()

  await page.getByRole('button', { name: 'Neu beginnen' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Neu beginnen' }).click()
  await pickFiles(page, 'diagram.fixed.txt')
  await expect(node(page, /^ZD00/)).toBeVisible()
  await expect(firstCopy(page).getByRole('button', { name: 'ZD10 aufklappen' })).toBeVisible()
  await expect(zd10Lines(page)).toHaveCount(0)
})
