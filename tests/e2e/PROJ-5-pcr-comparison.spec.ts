import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

/** Ausgangsstand and Vergleichsstand of the PCR-Gegenüberstellung (`ZWP1` with every kind of change, `ZWP2` nur Text). */
async function startComparison(page: Page) {
  await page.goto('/')
  await choose(page, 'Datei auswählen', 'compare-pcr-base.fixed.txt')
  await choose(page, 'Vergleichen mit …', 'compare-pcr-compare.fixed.txt')
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const pcrEntry = (page: Page, name: string) =>
  changes(page).getByRole('list', { name: 'PCRs' }).getByRole('listitem').filter({ hasText: name })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const juxtaposition = (page: Page) => details(page).getByRole('region', { name: 'Gegenüberstellung' })
const tree = (page: Page) => juxtaposition(page).getByRole('tree', { name: 'Vereinigter Baum' })
/** An entry of the vereinigten Baum by the start of its name (Änderungsart as text, then Ergebnis or header). */
const entry = (page: Page, name: RegExp) => tree(page).getByRole('treeitem', { name })

async function openZWP1(page: Page) {
  await pcrEntry(page, 'ZWP1').getByRole('button').click()
  await expect(juxtaposition(page)).toBeVisible()
}

test('the Änderungsliste shows Zahlen per PCR, „nur Text“ and „(Entscheidung geändert)“', async ({ page }) => {
  await startComparison(page)

  await expect(pcrEntry(page, 'ZWP1')).toHaveText(
    /~\s*ZWP1\s*geändert \(Entscheidung geändert\)\s*4 geändert · 3 neu · 3 entfernt/,
  )
  await expect(pcrEntry(page, 'ZWP2')).toHaveText(/~\s*ZWP2\s*nur Text\s*1 geändert/)
})

test('a click on a geänderte PCR makes it the Diagrammwurzel and shows the vereinigten Baum', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startComparison(page)
  await openZWP1(page)

  await expect(diagram(page).getByRole('group', { name: /^ZWP1/ })).toBeVisible()
  await expect(juxtaposition(page).getByRole('heading', { name: /ZWP1/ })).toBeVisible()
  await expect(juxtaposition(page).getByText('Ausgangsstand: ZWP1')).toBeVisible()
  await expect(juxtaposition(page).getByText('Vergleichsstand: ZWP1')).toBeVisible()
  await expect(juxtaposition(page).getByText('10 Abweichungen', { exact: true })).toBeVisible()
  await expect(pcrEntry(page, 'ZWP1').getByRole('button')).toHaveAttribute('aria-current', 'true')

  // Änderungsart per Fall as symbol (visible) and text.
  const removed = entry(page, /^entfernt\s*= 3\b/)
  await expect(removed.locator(':scope > [data-row]')).toContainText('−')
  const added = entry(page, /^neu\s*= 4\b/)
  await expect(added.locator(':scope > [data-row]')).toContainText('+')
  await expect(entry(page, /^geändert\s*= 2\b/)).toBeVisible()
  await expect(entry(page, /^geändert\s*\* sonst.*nur Text/)).toBeVisible()
  await expect(entry(page, /^geändert.*Entscheidung geändert/).first()).toBeVisible()

  // Whole ESG-Zweige and Lohnarten that exist on one side only.
  await expect(entry(page, /^als Ganzes entfernt\s*ESG 1/)).toBeVisible()
  await expect(entry(page, /als Ganzes neu\s*ESG 2/)).toBeVisible()
  await expect(entry(page, /als Ganzes entfernt\s*LA \/102/)).toBeVisible()
  await expect(entry(page, /als Ganzes neu\s*LA \/103/)).toBeVisible()
})

test('unveränderte Fälle start zugeklappt, geänderte with their ancestors aufgeklappt, also below „Entscheidung geändert“', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startComparison(page)
  await openZWP1(page)

  await expect(entry(page, /^geändert\s*ESG \*/)).toHaveAttribute('aria-expanded', 'true')
  await expect(entry(page, /^geändert\s*LA \/101/)).toHaveAttribute('aria-expanded', 'true')
  // Unchanged Lohnart without differences below: zugeklappt.
  const unchanged = entry(page, /^LA \/105/)
  await expect(unchanged).toHaveAttribute('aria-expanded', 'false')
  // Equal Unterfall of the Fall with „Entscheidung geändert“: aufgeklappt, its children visible.
  await expect(entry(page, /^= 1 /)).toHaveAttribute('aria-expanded', 'true')
  await expect(entry(page, /^= 1 /).getByRole('treeitem')).toHaveCount(2)

  // Opens by mouse like the PCR-Ansicht.
  await unchanged.locator(':scope > [data-row] > [title="Aufklappen"]').click()
  await expect(unchanged).toHaveAttribute('aria-expanded', 'true')
})

test('a geänderter Fall shows its Operationsfolge vorher and nachher with highlighted Operationen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startComparison(page)
  await openZWP1(page)

  const changed = entry(page, /^geändert\s*= 2\b/).locator(':scope > [data-row]')
  await expect(changed.getByText('vorher')).toBeVisible()
  await expect(changed.getByText('nachher')).toBeVisible()
  await expect(changed.locator('[data-marked]')).toHaveText([/ADDWT\s*\/101/, /ADDWT\s*\/102/])
  await expect(changed.locator('[data-marked]').first()).toContainText('abweichend:')

  // Another unknown operation is compared by its raw field.
  const unknown = entry(page, /^geändert\s*\* sonst\s*vorher.*QQQ12/).locator(':scope > [data-row]')
  await expect(unknown.locator('[data-marked]')).toHaveText([/QQQ12/, /QQQ13/])

  // Another split into Folgezeilen is no change.
  await expect(entry(page, /^= <\s*ADDWT\s*\/201/)).toBeVisible()
})

test('Verweise land in the Stand of their side, the Rohzeilen of both Stände are shown', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startComparison(page)
  await openZWP1(page)

  // Entfernter Fall: its PCR-Verweis opens ZWP3 from the Ausgangsstand.
  await entry(page, /^entfernt\s*= 3\b/).getByRole('button', { name: 'ZWP3' }).click()
  await expect(details(page).getByRole('heading', { name: 'ZWP3' })).toBeVisible()
  await expect(details(page).getByRole('status', { name: 'Änderungsart im Vergleich' })).toContainText('entfernt')
  await details(page).getByRole('button', { name: 'Zurück' }).click()

  // Neuer Fall: ZWP4 from the Vergleichsstand.
  await entry(page, /^neu\s*= 4\b/).getByRole('button', { name: 'ZWP4' }).click()
  await expect(details(page).getByRole('heading', { name: 'ZWP4' })).toBeVisible()
  await expect(details(page).getByRole('status', { name: 'Änderungsart im Vergleich' })).toContainText('neu')
  await details(page).getByRole('button', { name: 'Zurück' }).click()

  // Lohnart „vorher“: its Fundstellen in the Ausgangsstand; „nachher“: in the Vergleichsstand.
  const changed = entry(page, /^geändert\s*= 2\b/).locator(':scope > [data-row]')
  await changed.getByRole('button', { name: '/101' }).click()
  await expect(details(page)).toContainText('compare-pcr-base.fixed.txt')
  await expect(details(page)).not.toContainText('compare-pcr-compare.fixed.txt')
  await details(page).getByRole('button', { name: 'Zurück' }).click()
  await changed.getByRole('button', { name: '/102' }).click()
  await expect(details(page)).toContainText('compare-pcr-compare.fixed.txt')
  await expect(details(page)).not.toContainText('compare-pcr-base.fixed.txt')
  await details(page).getByRole('button', { name: 'Zurück' }).click()

  await juxtaposition(page).getByRole('button', { name: 'Rohzeilen', exact: true }).click()
  const base = juxtaposition(page).getByRole('list', { name: 'Rohzeilen Ausgangsstand' })
  const compare = juxtaposition(page).getByRole('list', { name: 'Rohzeilen Vergleichsstand' })
  await expect(base).toContainText('Sonst alt')
  await expect(base).not.toContainText('Sonst neu')
  await expect(compare).toContainText('Sonst neu')
  await expect(compare).toContainText('ZWP1*/101<       1 ELIMI *')
})

test('375 px: vereinigter Baum with Änderungsart, vorher/nachher and Rohzeilen, without horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await startComparison(page)
  await openZWP1(page)

  await expect(entry(page, /^entfernt\s*= 3\b/)).toBeVisible()
  await expect(entry(page, /^neu\s*= 4\b/)).toBeVisible()
  await expect(entry(page, /^LA \/105/)).toHaveAttribute('aria-expanded', 'false')
  await expect(entry(page, /^= 1 /)).toHaveAttribute('aria-expanded', 'true')
  const changed = entry(page, /^geändert\s*= 2\b/).locator(':scope > [data-row]')
  await expect(changed.getByText('vorher')).toBeVisible()
  await expect(changed.getByText('nachher')).toBeVisible()
  await expect(changed.locator('[data-marked]')).toHaveCount(2)

  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  await juxtaposition(page).getByRole('button', { name: 'Rohzeilen', exact: true }).click()
  await expect(juxtaposition(page).getByRole('list', { name: 'Rohzeilen Ausgangsstand' })).toBeVisible()
  await expect(juxtaposition(page).getByRole('list', { name: 'Rohzeilen Vergleichsstand' })).toBeVisible()
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})
