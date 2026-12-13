/**
 * PROJ-5 as a whole: the Erfolgskriterium of the spec as one test (pair `compare-e2e-*`), plus the cross-cutting
 * check over the views of the Vergleich (layout at 375 px and 1440 px, search in the Vergleichsstand, no console
 * errors, nothing leaves the browser).
 */
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { findLayoutProblems } from '../../scripts/accept-real-ui/layout.ts'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

/** Collects console errors, uncaught exceptions and requests that leave the local server. */
function watch(page: Page) {
  const errors: string[] = []
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && url.protocol !== 'data:' && url.protocol !== 'blob:')
      errors.push(`request: ${request.url()}`)
  })
  return errors
}

async function startComparison(page: Page, width: number) {
  await page.setViewportSize({ width, height: width < 768 ? 812 : 1000 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', 'compare-e2e-base.fixed.txt')
  await choose(page, 'Vergleichen mit …', 'compare-e2e-compare.fixed.txt')
  await expect(changes(page)).toBeVisible()
}

const header = (page: Page) => page.getByRole('banner')
const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const entry = (page: Page, group: 'Schemen' | 'PCRs', name: string) =>
  changes(page).getByRole('list', { name: group }).getByRole('listitem').filter({ hasText: name })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, name: string | RegExp) => diagram(page).getByRole('group', { name })
const removedMarkers = (page: Page) => diagram(page).getByRole('button', { name: /^\d+ Zeilen? entfernt$/ })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const juxtaposition = (page: Page) => details(page).getByRole('region', { name: 'Gegenüberstellung' })
const tree = (page: Page) => juxtaposition(page).getByRole('tree', { name: 'Vereinigter Baum' })

test('Erfolgskriterium: from „Vergleichen mit …“ over the marked diagram and both Gegenüberstellungen to „Vergleich beenden“', async ({
  page,
}) => {
  const errors = watch(page)
  await startComparison(page, 1600)

  // Änderungsliste: the geänderte Schema and the PCR with „Entscheidung geändert“; the unveränderte ZE10 is missing.
  await expect(entry(page, 'Schemen', 'ZE00')).toHaveText(/~\s*ZE00\s*geändert\s*1 entfernt/)
  await expect(entry(page, 'PCRs', 'ZEP1')).toHaveText(/~\s*ZEP1\s*geändert \(Entscheidung geändert\)/)
  await expect(entry(page, 'Schemen', 'ZE10')).toHaveCount(0)

  // Geändertes Schema → Diagrammwurzel with „1 Zeile entfernt“ where GON was.
  await entry(page, 'Schemen', 'ZE00').getByRole('button').click()
  await expect(node(page, /^ZE00/).first()).toBeVisible()
  await expect(removedMarkers(page)).toHaveText([/^−\s*1 Zeile entfernt$/])
  await removedMarkers(page).click()
  await expect(juxtaposition(page).getByRole('heading', { name: /ZE00/ })).toBeVisible()
  const anchor = juxtaposition(page).getByRole('table').locator('[data-anchor]')
  await expect(anchor).toContainText('GON')
  await expect(anchor).toBeInViewport()

  // Zugeklappter Aufruf with „Änderungen darunter“ → aufklappen → the geänderte PCR.
  const copy = node(page, /^003 COPY\s+ZE10/)
  await expect(copy).toHaveAccessibleName(/ Änderungen darunter$/)
  await copy.getByRole('button', { name: 'ZE10 aufklappen' }).click()
  // The PIT line of the geänderten PCR (it calls nothing further) carries the hint itself.
  const pit = node(page, /^002 PIT\s+ZEP1/)
  await expect(pit).toHaveAccessibleName(/ Änderungen darunter$/)

  // A click on the line shows the PCR-Ansicht of the Vergleichsstand.
  await pit.click()
  await expect(details(page).getByRole('tree', { name: 'PCR-Ansicht' })).toContainText('VWTCL')

  // Geänderte PCR from the Änderungsliste: Diagrammwurzel marked as geändert, the Gegenüberstellung shows the
  // Fall with „Entscheidung geändert“.
  await entry(page, 'PCRs', 'ZEP1').getByRole('button').click()
  await expect(node(page, /^ZEP1/)).toHaveAccessibleName(/^ZEP1\s+geändert/)
  await expect(tree(page).getByRole('treeitem', { name: /^geändert.*Entscheidung geändert/ }).first()).toBeVisible()

  // „Tauschen“: the removed line becomes a new one.
  await changes(page).getByRole('button', { name: 'Tauschen' }).click()
  await expect(entry(page, 'Schemen', 'ZE00')).toHaveText(/~\s*ZE00\s*geändert\s*1 neu/)
  await entry(page, 'Schemen', 'ZE00').getByRole('button').click()
  await expect(node(page, /^003 GON/)).toContainText('+neu')
  await expect(removedMarkers(page)).toHaveCount(0)

  // „Vergleich beenden“: back to the Stand (now the former Vergleichsstand) without marks.
  await header(page).getByRole('button', { name: 'Vergleich beenden' }).click()
  await expect(changes(page)).toHaveCount(0)
  await expect(diagram(page).locator('[data-change]')).toHaveCount(0)
  await expect(header(page).getByRole('button', { name: 'Vergleich beenden' })).toHaveCount(0)

  expect(errors).toEqual([])
})

for (const width of [375, 1440]) {
  test(`the views of the Vergleich have no layout problems at ${width} px`, async ({ page }) => {
    const errors = watch(page)
    await startComparison(page, width)
    const noOverflow = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    await noOverflow()
    expect(await findLayoutProblems(changes(page))).toEqual([])

    await entry(page, 'Schemen', 'ZE00').getByRole('button').click()
    await expect(juxtaposition(page)).toBeVisible()
    await noOverflow()
    expect(await findLayoutProblems(juxtaposition(page))).toEqual([])

    await entry(page, 'PCRs', 'ZEP1').getByRole('button').click()
    await expect(tree(page)).toBeVisible()
    await noOverflow()
    expect(await findLayoutProblems(juxtaposition(page))).toEqual([])

    expect(errors).toEqual([])
  })
}

test('the search looks in the Vergleichsstand', async ({ page }) => {
  await startComparison(page, 1600)
  await page.keyboard.press('Control+k')
  const searchBox = header(page).getByRole('combobox', { name: 'Suche' })
  await searchBox.fill('GON')
  // GON only exists in the Ausgangsstand.
  await expect(page.getByRole('listbox', { name: 'Suchtreffer' }).getByRole('option')).toHaveCount(0)
  await searchBox.fill('VWTCL')
  await expect(page.getByRole('listbox', { name: 'Suchtreffer' }).getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(details(page)).toContainText('compare-e2e-compare.fixed.txt')
  await expect(details(page)).not.toContainText('compare-e2e-base.fixed.txt')
})

/** Every visible text in `scope` (with its ratio) whose contrast against the first opaque background behind it is below WCAG AA. */
function lowContrast(scope: ReturnType<Page['locator']>) {
  return scope.evaluate((root) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    const rgba = (color: string) => {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      return [...context.getImageData(0, 0, 1, 1).data]
    }
    const luminance = (color: string) => {
      const [r, g, b] = rgba(color).map((v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const found: string[] = []
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== '')
      if (!own || !(el as HTMLElement).checkVisibility?.() || el.closest('.sr-only')) continue
      // The Kürzel-Badges (LA, OP, …) are those of PROJ-1 to PROJ-4, outside this check.
      if (el.closest('[data-slot="badge"]')) continue
      const style = getComputedStyle(el)
      if (Number(style.opacity) < 1) continue
      // Background: the translucent layers behind the text over the first opaque one.
      const layers: number[][] = []
      for (let at: Element | null = el; at; at = at.parentElement) {
        const layer = rgba(getComputedStyle(at).backgroundColor)
        if (layer[3] === 0) continue
        layers.push(layer)
        if (layer[3] === 255) break
      }
      let [r, g, b] = [255, 255, 255]
      for (const [lr, lg, lb, la] of layers.reverse()) {
        const a = la! / 255
        ;[r, g, b] = [lr! * a + r * (1 - a), lg! * a + g * (1 - a), lb! * a + b * (1 - a)]
      }
      const fg = luminance(style.color)
      const bg = luminance(`rgb(${r} ${g} ${b})`)
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
      if (ratio < 4.5) found.push(`${el.textContent!.trim().slice(0, 40)}: ${ratio.toFixed(2)}`)
    }
    return found
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test(`all texts of the Änderungsliste and the Gegenüberstellungen have WCAG-AA contrast (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    for (const [pair, group, name] of [
      ['schema', 'Schemen', 'ZS00'],
      ['pcr', 'PCRs', 'ZWP1'],
    ] as const) {
      await page.setViewportSize({ width: 1600, height: 1000 })
      await page.goto('/')
      await choose(page, 'Datei auswählen', `compare-${pair}-base.fixed.txt`)
      await choose(page, 'Vergleichen mit …', `compare-${pair}-compare.fixed.txt`)
      await entry(page, group, name).getByRole('button').click()
      await expect(juxtaposition(page)).toBeVisible()
      expect(await lowContrast(changes(page))).toEqual([])
      expect(await lowContrast(juxtaposition(page))).toEqual([])
    }
  })
}
