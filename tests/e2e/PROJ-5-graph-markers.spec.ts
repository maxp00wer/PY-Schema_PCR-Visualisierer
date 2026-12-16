import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

/** Loads the pair `compare-<pair>-*` as Ausgangsstand and Vergleichsstand (tall window: the whole diagram renders). */
async function startComparison(page: Page, pair: 'schema' | 'graph' | 'deactivated') {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', `compare-${pair}-base.fixed.txt`)
  await choose(page, 'Vergleichen mit …', `compare-${pair}-compare.fixed.txt`)
  await expect(changes(page)).toBeVisible()
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const entry = (page: Page, group: 'Schemen' | 'PCRs', name: string) =>
  changes(page).getByRole('list', { name: group }).getByRole('listitem').filter({ hasText: name })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, name: string | RegExp) => diagram(page).getByRole('group', { name })
const removedMarkers = (page: Page) => diagram(page).getByRole('button', { name: /^\d+ Zeilen? entfernt$/ })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const juxtaposition = (page: Page) => details(page).getByRole('region', { name: 'Gegenüberstellung' })

/** Top edge of an element on the screen. */
const top = async (locator: Locator) => (await locator.boundingBox())!.y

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

test('geänderte, neue, nur im Text geänderte, aktivierte and deaktivierte Zeilen carry symbol and text', async ({ page }) => {
  await startComparison(page, 'schema')
  await expect(node(page, /^ZS00/)).toBeVisible()

  await expect(node(page, /^004 PRINT/)).toHaveAccessibleName(/ geändert$/)
  await expect(node(page, /^004 PRINT/)).toContainText('~geändert')
  await expect(node(page, /^006 RAB/)).toContainText('+neu')
  await expect(node(page, /^015 P0003/)).toContainText('+neu')
  await expect(node(page, /^010 ZLIM/)).toContainText('~geändertnur Text')
  await expect(node(page, /^008 CHECK/)).toHaveAccessibleName(/ Pruefung geändert deaktiviert$/)
  await expect(node(page, /^009 OPT/)).toContainText('~geändertaktiviert')
  // Unveränderte Zeilen stay as they are.
  await expect(node(page, /^003 WPBP/).locator('[data-change]')).toHaveCount(0)
})

/** How often the word „deaktiviert“ occurs (not „deaktiviertem“). */
const deactivatedCount = (text: string) => text.match(/\bdeaktiviert\b/g)?.length ?? 0

test('a line deaktiviert im Vergleich names „deaktiviert“ once, other deactivated lines keep their status', async ({ page }) => {
  await startComparison(page, 'deactivated')
  await expect(node(page, /^ZQ00/)).toBeVisible()

  // 002 CHECK and the Klammeranfang 003 BLOCK BEG were deaktiviert im Vergleich: only the Vergleichsangabe says so.
  for (const name of [/^002 CHECK/, /^003 BLOCK/]) {
    const deactivated = node(page, name)
    await expect(deactivated).toContainText('~geändertdeaktiviert')
    expect(deactivatedCount(await deactivated.innerText())).toBe(1)
    await expect(deactivated).toHaveAccessibleName(/ geändert deaktiviert$/)
    expect(deactivatedCount((await deactivated.getAttribute('aria-label'))!)).toBe(1)
    expect(deactivatedCount((await deactivated.getAttribute('title'))!)).toBe(1)
    // Still drawn as a deactivated node.
    await expect(deactivated).toHaveClass(/border-dashed/)
  }

  // Deactivated lines whose Ausführungskennzeichen did not change keep the status „deaktiviert“.
  await expect(node(page, /^006 ZLIM/)).toContainText('deaktiviert~geändertnur Text')
  await expect(node(page, /^007 PRINT/)).toContainText('deaktiviert')
  await expect(node(page, /^007 PRINT/).locator('[data-change]')).toHaveCount(0)
  await expect(node(page, /^008 OPT/)).toContainText('deaktiviert+neu')
  for (const name of [/^006 ZLIM/, /^007 PRINT/, /^008 OPT/]) {
    expect(deactivatedCount(await node(page, name).innerText())).toBe(1)
    await expect(node(page, name)).toHaveClass(/border-dashed/)
  }
})

test('„n Zeilen entfernt“ stands at the start, in the middle and at the end, and opens the Gegenüberstellung there', async ({
  page,
}) => {
  await startComparison(page, 'schema')

  await expect(removedMarkers(page)).toHaveCount(4)
  await expect(removedMarkers(page)).toHaveText([/1 Zeile entfernt/, /1 Zeile entfernt/, /1 Zeile entfernt/, /1 Zeile entfernt/])
  const [start, middle, between, end] = await removedMarkers(page).all()
  // Start: between the root and the first line; middle: before RAB (GON removed) and between the comments 011 and 013.
  expect(await top(start!)).toBeGreaterThan(await top(node(page, /^ZS00/)))
  expect(await top(start!)).toBeLessThan(await top(node(page, /^002 COM/)))
  expect(await top(middle!)).toBeGreaterThan(await top(node(page, /^005 COM/)))
  expect(await top(middle!)).toBeLessThan(await top(node(page, /^006 RAB/)))
  expect(await top(between!)).toBeGreaterThan(await top(node(page, /^011 COM/)))
  expect(await top(between!)).toBeLessThan(await top(node(page, /^013 COM/)))
  expect(await top(end!)).toBeGreaterThan(await top(node(page, /^023 COM/)))

  await middle!.click()
  await expect(juxtaposition(page)).toBeVisible()
  const gon = juxtaposition(page).getByRole('table').locator('[data-anchor]')
  await expect(gon).toContainText('GON')
  await expect(gon).toBeInViewport()
  // The diagram stays.
  await expect(node(page, /^ZS00/)).toBeVisible()
})

test('markers are reachable by keyboard; Enter on „n Zeilen entfernt“ opens the Gegenüberstellung', async ({ page }) => {
  await startComparison(page, 'schema')

  // Tab into the diagram (root first), ↓ reaches the marker before the first line.
  await changes(page).getByRole('button').first().focus()
  await expect
    .poll(async () => {
      await page.keyboard.press('Tab')
      return node(page, /^ZS00/).evaluate((el) => el === document.activeElement)
    })
    .toBe(true)
  await page.keyboard.press('ArrowDown')
  await expect(removedMarkers(page).first()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(juxtaposition(page).getByRole('table').locator('[data-anchor]')).toContainText('Am Anfang entfernt')

  // The changed lines are nodes in the same keyboard order, with their marks in the accessible name.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(node(page, /^004 PRINT/)).toBeFocused()
})

test('an aufgeklapptes Unterschema is marked against its own partner, a neues Unterschema is all neu', async ({ page }) => {
  await startComparison(page, 'graph')
  await expect(node(page, /^ZG00/)).toBeVisible()
  await expect(node(page, /^005 COPY/)).toContainText('+neu')

  await node(page, /^002 COPY/).getByRole('button', { name: 'ZG10 aufklappen' }).click()
  await expect(node(page, /^003 PRINT\s+NP\s+RT/)).toContainText('~geändert')
  const marker = removedMarkers(page)
  await expect(marker).toHaveCount(1)
  expect(await top(marker)).toBeGreaterThan(await top(node(page, /^003 PRINT/)))

  await marker.click()
  await expect(juxtaposition(page).getByRole('heading', { name: 'ZG10' })).toBeVisible()
  await expect(juxtaposition(page).getByRole('table').locator('[data-anchor]')).toContainText('GON')
  // The Diagrammwurzel stays ZG00.
  await expect(node(page, /^ZG00/)).toBeVisible()

  await node(page, /^005 COPY/).getByRole('button', { name: 'ZG20 aufklappen' }).click()
  await expect(node(page, /^001 COM\s+Neues Unterschema/)).toContainText('+neu')
  await expect(node(page, /^002 WPBP/).last()).toContainText('+neu')
})

test('PCR-Knoten carry their Änderungsart: geändert, nur Text, neu', async ({ page }) => {
  await startComparison(page, 'graph')

  await entry(page, 'PCRs', 'ZGP1').getByRole('button').click()
  await expect(node(page, /^ZGP1/)).toHaveAccessibleName('ZGP1 geändert')
  await expect(node(page, /^ZGP1/)).toContainText('~geändert')

  await entry(page, 'PCRs', 'ZGP2').getByRole('button').click()
  await expect(node(page, /^ZGP2/)).toContainText('~geändertnur Text')

  await entry(page, 'PCRs', 'ZGP3').getByRole('button').first().click()
  await expect(node(page, /^ZGP3/)).toContainText('+neu')
})

test('a click on a line of the Vergleichsstand in the Gegenüberstellung marks it in the diagram', async ({ page }) => {
  await startComparison(page, 'schema')
  await entry(page, 'Schemen', 'ZS00').getByRole('button').click()
  await expect(juxtaposition(page)).toBeVisible()

  // Mouse: anywhere on the row.
  await juxtaposition(page).getByRole('row').filter({ hasText: 'RAB' }).click()
  await expect(node(page, /^006 RAB/)).toHaveAttribute('aria-current', 'true')
  await expect(node(page, /^006 RAB/)).toContainText('markiert')

  // Keyboard: the Zeilennummer is a button.
  const lineNo = juxtaposition(page).getByRole('table').getByRole('button', { name: '010', exact: true })
  await expect(lineNo).toHaveAccessibleDescription('Zeile 010 im Diagramm markieren')
  await lineNo.press('Enter')
  await expect(node(page, /^010 ZLIM/)).toHaveAttribute('aria-current', 'true')
  await expect(node(page, /^006 RAB/)).not.toHaveAttribute('aria-current', 'true')
})

test('a line of a schema that is not the Diagrammwurzel marks nothing', async ({ page }) => {
  await startComparison(page, 'graph')
  await node(page, /^002 COPY/).getByRole('button', { name: 'ZG10 aufklappen' }).click()
  await removedMarkers(page).click()
  await expect(juxtaposition(page).getByRole('heading', { name: 'ZG10' })).toBeVisible()

  await juxtaposition(page).getByRole('row').filter({ hasText: 'PRINT' }).click()
  await expect(diagram(page).locator('[aria-current="true"]')).toHaveCount(0)
})

test('the legend explains the Vergleichsmarkierungen only during a Vergleich', async ({ page }) => {
  await startComparison(page, 'schema')
  await diagram(page).getByRole('button', { name: 'Legende' }).click()
  const legend = diagram(page).getByRole('list', { name: 'Legende' })
  await expect(legend.getByRole('heading', { name: 'Vergleich' })).toBeVisible()
  for (const text of ['~geändert', '+neu', 'nur Text', 'aktiviert', 'deaktiviert', '2 Zeilen entfernt'])
    await expect(legend.getByText(text, { exact: false }).first()).toBeVisible()

  await page.getByRole('button', { name: 'Vergleich beenden' }).click()
  await expect(node(page, /^ZS00/)).toBeVisible()
  await diagram(page).getByRole('button', { name: 'Legende' }).click()
  await expect(diagram(page).getByRole('list', { name: 'Legende' }).getByRole('heading', { name: 'Vergleich' })).toHaveCount(0)
})

test('without a Vergleich the diagram has no Vergleichsmarkierungen', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1400 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', 'compare-schema-compare.fixed.txt')
  await expect(node(page, /^ZS00/)).toBeVisible()
  await expect(node(page, /^006 RAB/)).toBeVisible()

  await expect(diagram(page).locator('[data-change]')).toHaveCount(0)
  await expect(removedMarkers(page)).toHaveCount(0)
  // 011 and 013 stay one Kommentarknoten.
  await expect(node(page, /^011 COM.*013 COM/)).toBeVisible()
})

for (const scheme of ['light', 'dark'] as const) {
  test(`Vergleichsmarkierungen in the diagram have WCAG-AA contrast (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await startComparison(page, 'schema')
    await expect(node(page, /^ZS00/)).toBeVisible()

    const samples = [
      node(page, /^004 PRINT/).locator('[data-change]').getByText('~'),
      node(page, /^004 PRINT/).locator('[data-change]').getByText('geändert'),
      node(page, /^004 PRINT/).locator('code'),
      node(page, /^006 RAB/).locator('[data-change]').getByText('+'),
      node(page, /^006 RAB/).locator('[data-change]').getByText('neu'),
      node(page, /^010 ZLIM/).getByText('nur Text'),
      node(page, /^008 CHECK/).locator('code'),
      node(page, /^008 CHECK/).locator('[data-change]').getByText('deaktiviert'),
      node(page, /^009 OPT/).locator('[data-change]').getByText('aktiviert'),
      node(page, /^011 COM/).locator('code').first(),
      removedMarkers(page).first().getByText('−'),
      removedMarkers(page).first().getByText('1 Zeile entfernt'),
    ]
    for (const sample of samples) expect(await contrastOf(sample), await sample.innerText()).toBeGreaterThanOrEqual(4.5)
  })
}
