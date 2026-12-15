import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

async function choose(page: Page, button: string, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button, exact: true }).click()
  await (await chooser).setFiles(fixture(name))
}

/** Ausgangsstand via the empty state, Vergleichsstand via „Vergleichen mit …“. */
async function compare(page: Page, base: string, other: string) {
  await page.setViewportSize({ width: 1600, height: 1200 })
  await page.goto('/')
  await choose(page, 'Datei auswählen', base)
  await choose(page, 'Vergleichen mit …', other)
  await expect(changes(page)).toBeVisible()
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const diagram = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Ablaufdiagramm' })
const node = (page: Page, text: string | RegExp) => diagram(page).getByRole('group', { name: text })
const details = (page: Page) => page.getByRole('complementary', { name: 'Details' })
const heading = (page: Page) => details(page).getByRole('heading', { level: 2 })
const mark = (page: Page) => details(page).getByRole('status', { name: 'Änderungsart im Vergleich' })
const back = (page: Page) => details(page).getByRole('button', { name: 'Zurück' })
const openAsDiagram = (page: Page) => details(page).getByRole('button', { name: 'Als Diagramm öffnen' })
const ref = (page: Page, name: string) =>
  details(page).getByRole('tree', { name: 'PCR-Ansicht' }).getByRole('button', { name })
const items = (page: Page, group: string) => changes(page).getByRole('list', { name: group }).getByRole('listitem')
const click = (page: Page, group: string, name: string) =>
  items(page, group).filter({ hasText: name }).getByRole('button').first().click()

test('a Stand without resolution against one with resolution lists only „? nicht vergleichbar“, in both directions', async ({
  page,
}) => {
  await compare(page, 'compare-unresolved-base.fixed.txt', 'compare-unresolved-compare.fixed.txt')
  await expect(items(page, 'Schemen')).toHaveText([
    /\?\s*ZU10\s*nicht vergleichbar/,
    /\?\s*ZU11\s*nicht vergleichbar/,
    /\?\s*ZU20\s*nicht vergleichbar/,
    /\?\s*ZU21\s*nicht vergleichbar/,
  ])
  await expect(items(page, 'PCRs')).toHaveText([/\?\s*ZUP1/, /\?\s*ZUP2/, /\?\s*ZUP3/])
  await expect(changes(page).getByText(/entfernt|neu/)).toHaveCount(0)

  await compare(page, 'compare-unresolved-compare.fixed.txt', 'compare-unresolved-base.fixed.txt')
  await expect(items(page, 'Schemen')).toHaveText([/\?\s*ZU10/, /\?\s*ZU11/, /\?\s*ZU20/, /\?\s*ZU21/])
  await expect(items(page, 'PCRs')).toHaveText([/\?\s*ZUP1/, /\?\s*ZUP2/, /\?\s*ZUP3/])
  await expect(changes(page).getByText(/entfernt|neu/)).toHaveCount(0)
})

test('nicht vergleichbar is sorted after entfernt', async ({ page }) => {
  await compare(page, 'compare-nocaller-base.fixed.txt', 'compare-nocaller-incomplete.fixed.txt')
  await expect(items(page, 'Schemen')).toHaveText([
    /~\s*ZN00\s*geändert/,
    /−\s*ZN20\s*entfernt/,
    /\?\s*ZN10\s*nicht vergleichbar/,
  ])
  // Without any caller, but the Vergleichsstand has Fehlende Objekte: nicht vergleichbar, not entfernt.
  await expect(items(page, 'PCRs')).toHaveText([/\?\s*ZNP8\s*nicht vergleichbar/, /\?\s*ZNP9\s*nicht vergleichbar/])
})

test('a neues object becomes Diagrammwurzel and shows its view with the Kennzeichen „neu“', async ({ page }) => {
  await compare(page, 'compare-copy-base.fixed.txt', 'compare-copy-compare.fixed.txt')
  await expect(node(page, /^ZV00/)).toBeVisible()

  await click(page, 'Schemen', 'ZDV0')

  await expect(node(page, /^ZDV0/)).toBeVisible()
  await expect(heading(page)).toHaveText('ZDV0')
  await expect(mark(page)).toHaveText(/\+\s*neu/)
  await expect(details(page).getByText('ZDV0 003 COPY  ZDV1')).toBeVisible()
})

test('an entferntes object shows its view from the Ausgangsstand with „entfernt“; the diagram stays', async ({ page }) => {
  await compare(page, 'compare-copy-compare.fixed.txt', 'compare-copy-base.fixed.txt')
  await expect(node(page, /^ZV00/)).toBeVisible()

  await click(page, 'Schemen', 'ZDV1')

  await expect(heading(page)).toHaveText('ZDV1')
  await expect(mark(page)).toHaveText(/−\s*entfernt/)
  await expect(details(page).getByText('ZDV1 002 PIT   ZDP1 GEN')).toBeVisible()
  await expect(openAsDiagram(page)).toHaveCount(0)
  await expect(node(page, /^ZV00/)).toBeVisible()
  await expect(node(page, /^ZDV1/)).toHaveCount(0)

  // The calling Schemazeile of the Ausgangsstand opens there; „Zurück“ leads back.
  await details(page).getByRole('list', { name: 'Aufgerufen aus', exact: true }).getByRole('button', { name: /ZDV0 003/ }).click()
  await expect(heading(page)).toHaveText('ZDV0')
  await expect(mark(page)).toHaveText(/−\s*entfernt/)
  await expect(node(page, /^ZV00/)).toBeVisible()
  await back(page).click()
  await expect(heading(page)).toHaveText('ZDV1')
})

test('a nicht vergleichbares object of the Vergleichsstand shows the Grund and becomes Diagrammwurzel', async ({ page }) => {
  await compare(page, 'compare-unresolved-base.fixed.txt', 'compare-unresolved-compare.fixed.txt')

  await click(page, 'PCRs', 'ZUP1')

  await expect(node(page, /^ZUP1/)).toBeVisible()
  await expect(heading(page)).toHaveText('ZUP1')
  await expect(mark(page)).toHaveText(/\?\s*nicht vergleichbar\s*Fehlt im Export des Ausgangsstands\./)

  // Jump to the called PCR (PROJ-3), „Zurück“ and „Als Diagramm öffnen“ work as usual.
  await ref(page, 'ZUP3').click()
  await expect(heading(page)).toHaveText('ZUP3')
  await expect(mark(page)).toHaveText(/nicht vergleichbar/)
  await back(page).click()
  await expect(heading(page)).toHaveText('ZUP1')
  await ref(page, 'ZUP3').click()
  await openAsDiagram(page).click()
  await expect(node(page, /^ZUP3$/)).toBeVisible()
  await expect(heading(page)).toHaveText('ZUP3')
})

test('a nicht vergleichbares object of the Ausgangsstand shows its view from there and leaves the diagram', async ({ page }) => {
  await compare(page, 'compare-unresolved-compare.fixed.txt', 'compare-unresolved-base.fixed.txt')
  await expect(node(page, /^ZU00/)).toBeVisible()

  await click(page, 'PCRs', 'ZUP1')

  await expect(heading(page)).toHaveText('ZUP1')
  await expect(mark(page)).toHaveText(/\?\s*nicht vergleichbar\s*Fehlt im Export des Vergleichsstands\./)
  await expect(openAsDiagram(page)).toHaveCount(0)
  await expect(node(page, /^ZU00/)).toBeVisible()

  // A jump stays in the Ausgangsstand (ZUP3 is not in the Vergleichsstand at all).
  await ref(page, 'ZUP3').click()
  await expect(heading(page)).toHaveText('ZUP3')
  await expect(mark(page)).toHaveText(/nicht vergleichbar/)
  await back(page).click()
  await expect(heading(page)).toHaveText('ZUP1')
})
