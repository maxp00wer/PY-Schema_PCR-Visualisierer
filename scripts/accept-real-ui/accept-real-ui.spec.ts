/**
 * Abnahme mit echten Exporten, Sichtprüfung: `npm run accept:real:ui`.
 *
 * Lädt jede Datei in `fixtures/private/` (gitignored, nie committen) einzeln in die laufende
 * App und macht Screenshots fester Ansichten, je hell und dunkel in 1440 und 375 px Breite.
 * Welches Objekt eine Ansicht zeigt, kommt aus dem Stand des Imports (plan.ts); angesteuert
 * wird über die Oberfläche (Übersicht oder Suche). Die Bilder landen in `accept-screenshots/` (gitignored), die Pfade
 * stehen am Ende des Laufs. Nach jedem Bild sucht die Überlauf- und Überlagerungserkennung (layout.ts)
 * nach Text, der über seinen Platz läuft; Treffer werden aufgelistet, lassen den Lauf aber nicht
 * scheitern. Die Bilder bewertet der Mensch.
 * Je Vergleichspaar in `fixtures/private/vergleich/<name>/` (ausgang/*.txt, vergleich/*.txt) zusätzlich: Änderungsliste,
 * Diagramm mit Markierungen (Hauptschema, erste Ebene aufgeklappt) und Gegenüberstellung von Schema und PCR
 * (compare-plan.ts), in denselben Breiten und Farbmodi.
 * Die Dokumentation (PROJ-6) des ersten Hauptschemas: Dialog „Dokumentation erstellen“ (hell und dunkel) und die
 * heruntergeladene, im Browser geöffnete HTML-Datei (nur hell, sie hat kein dunkles Layout), je 1440 und 375 px. Die
 * HTML-Datei bleibt neben den Screenshots liegen (`<Export>__dokumentation.html`, enthält Kundenlogik). Die HTML-Datei
 * zusätzlich an den belasteten Stellen (#112): an den Abschnitt des Schemas und den der PCR mit den meisten Zeilen dieser Dokumentation gescrollt, je
 * 1440 und 375 px, die Layout-Prüfung auf diesem Abschnitt.
 * Ohne Dateien wird der Lauf übersprungen.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { anchorOf } from '@/features/documentation/structure'
import { emptyStand } from '@/model/stand'
import { addExport } from '@/parser'
import { privateExports, privatePairs, SCREENSHOT_DIR, type PrivatePair } from '../paths'
import { captureView } from './capture'
import { COMPARE_VIEW_LABELS, compareScreenshotFile, planCompareViews, type CompareViewPlan } from './compare-plan'
import { findLayoutProblems, summarizeLayoutProblems } from './layout'
import {
  documentationHtmlFile,
  DOCUMENTATION_HTML_VIEWS,
  planViews,
  screenshotFile,
  screenshotsViewport,
  THEMES,
  themesOf,
  VIEW_LABELS,
  WIDTHS,
  type ViewId,
  type ViewPlan,
} from './plan'
import {
  choose,
  chooseHit,
  closeSearch,
  details,
  diagnosesList,
  diagram,
  expandFirstLevel,
  expectReadable,
  loadExport,
  loadPair,
  main,
  openDocumentationDialog,
  openDocumentationHtml,
  search,
  SEARCH_GROUP_OF,
  setTheme,
  showDiagnoses,
  showDocumentationSection,
  waitForToasts,
  type Theme,
} from './ui'

const exports = privateExports()
const pairs = privatePairs()

// Playwright fails a run without tests, so an empty fixtures/private/ gets one skipped test.
if (exports.length === 0 && pairs.length === 0) test.skip('accept:real:ui: keine Exporte in fixtures/private/', () => {})

/**
 * Brings the view up in the UI and returns the part of the page it is about. The views of the HTML file of the
 * Dokumentation return a part of a new page with the opened file (saved to `htmlFile`): its body, or the section of the
 * schema or PCR, scrolled to; the caller closes the page.
 */
async function show(page: Page, plan: ViewPlan, htmlFile: string): Promise<Locator> {
  if ('skipped' in plan) throw new Error(`${plan.view} skipped`)
  // „Start nach dem Import“ shows the import summary; the other views come without it.
  if (plan.view !== 'start') await waitForToasts(page)
  switch (plan.view) {
    case 'start':
      return page.locator('body')
    case 'main-schema-expanded':
      await expandFirstLevel(page)
      return diagram(page)
    case 'schema-details':
      await choose(page, 'Schemen', plan.schema)
      return details(page)
    case 'pcr-details':
      await choose(page, 'PCRs', plan.pcr)
      return details(page)
    case 'pcr-call-tree':
      await choose(page, 'PCRs', plan.pcr)
      return main(page)
    case 'diagnoses':
      await showDiagnoses(page)
      return diagnosesList(page)
    case 'pcr-esg-branches':
      await choose(page, 'PCRs', plan.pcr)
      await expectReadable(page)
      return details(page)
    case 'wage-type-hits': {
      const column = await chooseHit(page, 'Lohnarten', plan.wageType)
      for (const section of ['Verarbeitet', 'Erzeugt'])
        await expect(column.getByRole('heading', { level: 3, name: section, exact: true })).toBeVisible()
      return column
    }
    case 'operation-pcrs': {
      const column = await chooseHit(page, 'Operationen', plan.operation)
      await expect(column.getByTitle('Operation', { exact: true })).toHaveText('OP')
      return column
    }
    case 'called-from': {
      const column = await chooseHit(page, SEARCH_GROUP_OF[plan.kind], plan.name)
      const heading = column.getByRole('heading', { name: 'Aufgerufen aus', level: 3 })
      await expect(column.getByRole('list', { name: 'Aufgerufen aus' })).toBeVisible()
      await heading.scrollIntoViewIfNeeded()
      // The Abschnitt: heading and list of the Aufrufstellen.
      return heading.locator('xpath=..')
    }
    case 'documentation-dialog':
      return openDocumentationDialog(page, plan.schema)
    case 'documentation-html':
      return (await openDocumentationHtml(page, plan.schema, htmlFile)).locator('body')
    case 'documentation-html-schema':
    case 'documentation-html-pcr': {
      const html = await openDocumentationHtml(page, plan.schema, htmlFile)
      const kind = plan.view === 'documentation-html-schema' ? 'schema' : 'pcr'
      return showDocumentationSection(html, anchorOf({ kind, name: plan.object }))
    }
    case 'search-hits': {
      const list = await search(page, plan.text)
      await expect(list.getByRole('option').first()).toBeVisible()
      // For the Überlauf- und Überlagerungserkennung: the header contains the field with the Suchtext
      // (below 640 px opened over it) and the hit list floating below it.
      return page.getByRole('banner')
    }
  }
}

/**
 * Switches to the theme and returns the part of the page the view is about. The open search
 * closes on the click on „Farbmodus wechseln“ (below 640 px its field even covers it), so the
 * hit list is closed for the switch and opened again in the new theme. The open Dokumentationsdialog covers the
 * page (modal): closed for the switch and opened again. The HTML file of the Dokumentation has no theme.
 */
async function switchTheme(page: Page, plan: ViewPlan, theme: Theme, target: Locator, htmlFile: string): Promise<Locator> {
  if (DOCUMENTATION_HTML_VIEWS.includes(plan.view)) return target
  if (plan.view === 'documentation-dialog') {
    await page.keyboard.press('Escape')
    await setTheme(page, theme)
    return show(page, plan, htmlFile)
  }
  if (plan.view !== 'search-hits') {
    await setTheme(page, theme)
    return target
  }
  await closeSearch(page)
  await setTheme(page, theme)
  return show(page, plan, htmlFile)
}

/** One view in one theme and width, as the page shows it right now. */
interface Shot {
  readonly page: Page
  /** The part of the page the view is about (the whole page for „start“). */
  readonly target: Locator
  readonly exportName: string
  readonly view: ViewId
  readonly theme: Theme
  readonly width: number
}

/**
 * Takes the screenshot of one view in one theme and width and returns what the Überlauf- und
 * Überlagerungserkennung (#38) finds in the part of the page the view is about. Findings never
 * fail the run. Viewport or part: `screenshotsViewport`.
 */
async function capture(shot: Shot): Promise<string[]> {
  const file = join(SCREENSHOT_DIR, screenshotFile(shot.exportName, shot.view, shot.theme, shot.width))
  await captureView(shot.page, shot.target, file, { viewport: screenshotsViewport(shot.view, shot.width) })
  return summarizeLayoutProblems(await findLayoutProblems(shot.target))
}

for (const { name, path } of exports) {
  test(name, async ({ page }) => {
    const result = addExport(emptyStand(), { name, bytes: new Uint8Array(readFileSync(path)) })
    if (result.status === 'rejected') {
      console.log(`■ ${name}: abgelehnt (${result.reason}), keine Screenshots`)
      test.skip(true, `abgelehnt: ${result.reason}`)
      return
    }
    const plans = planViews(result.stand)
    const report: string[] = plans.flatMap((p) =>
      'skipped' in p ? [`  übersprungen: ${VIEW_LABELS[p.view]} (${p.skipped})`] : [],
    )

    // The downloaded Dokumentation holds customer logic: next to the screenshots (gitignored), overwritten by each download.
    const htmlFile = join(SCREENSHOT_DIR, documentationHtmlFile(name))
    // A view that fails ends the export; the findings of the views before it are printed anyway.
    try {
      for (const width of WIDTHS) {
        await loadExport(page, path, width)
        for (const plan of plans) {
          if ('skipped' in plan) continue
          const label = VIEW_LABELS[plan.view]
          const target = await test.step(`${width}px ${label}`, () => show(page, plan, htmlFile))
          for (const theme of themesOf(plan.view)) {
            const shown = await switchTheme(page, plan, theme, target, htmlFile)
            const findings = await capture({ page: shown.page(), target: shown, exportName: name, view: plan.view, theme, width })
            if (findings.length > 0) report.push(`  ${label} ${theme} ${width}px:`, ...findings.map((f) => `    ${f}`))
          }
          if (DOCUMENTATION_HTML_VIEWS.includes(plan.view)) await target.page().close()
          if (plan.view === 'documentation-dialog') await page.keyboard.press('Escape')
        }
      }
    } finally {
      console.log([`■ ${name}`, ...report].join('\n'))
    }
  })
}

const changes = (page: Page) => page.getByRole('region', { name: 'Änderungsliste' })
const juxtaposition = (page: Page) => details(page).getByRole('region', { name: 'Gegenüberstellung' })

/** Brings a view of the Vergleich up in the UI and returns the part of the page it is about. */
async function showCompare(page: Page, plan: CompareViewPlan): Promise<Locator> {
  if ('skipped' in plan) throw new Error(`${plan.view} skipped`)
  await waitForToasts(page)
  switch (plan.view) {
    case 'change-list':
      return changes(page)
    case 'diagram-marks':
      await expandFirstLevel(page)
      return diagram(page)
    case 'schema-comparison':
    case 'pcr-comparison': {
      const group = plan.view === 'schema-comparison' ? 'Schemen' : 'PCRs'
      await changes(page)
        .getByRole('list', { name: group })
        .getByRole('listitem')
        .filter({ has: page.getByText(plan.name, { exact: true }) })
        .first()
        .getByRole('button')
        .first()
        .click()
      await expect(juxtaposition(page)).toBeVisible()
      await page.mouse.move(0, 0)
      return juxtaposition(page)
    }
  }
}

const standOf = (files: PrivatePair['base']) =>
  files.reduce((stand, { name, path }) => {
    const result = addExport(stand, { name, bytes: new Uint8Array(readFileSync(path)) })
    if (result.status === 'rejected') throw new Error(`${name}: abgelehnt (${result.reason})`)
    return result.stand
  }, emptyStand())

for (const pair of pairs) {
  test(`Vergleichspaar ${pair.name}`, async ({ page }) => {
    const plans = planCompareViews(standOf(pair.base), standOf(pair.compare))
    const report: string[] = plans.flatMap((p) =>
      'skipped' in p ? [`  übersprungen: ${COMPARE_VIEW_LABELS[p.view]} (${p.skipped})`] : [],
    )
    try {
      for (const width of WIDTHS) {
        await loadPair(page, pair.base.map((f) => f.path), pair.compare.map((f) => f.path), width)
        for (const plan of plans) {
          if ('skipped' in plan) continue
          const label = COMPARE_VIEW_LABELS[plan.view]
          const target = await test.step(`${width}px ${label}`, () => showCompare(page, plan))
          for (const theme of THEMES) {
            await setTheme(page, theme)
            const file = join(SCREENSHOT_DIR, compareScreenshotFile(pair.name, plan.view, theme, width))
            await captureView(page, target, file, { viewport: width >= 768 })
            const findings = summarizeLayoutProblems(await findLayoutProblems(target))
            if (findings.length > 0) report.push(`  ${label} ${theme} ${width}px:`, ...findings.map((f) => `    ${f}`))
          }
        }
      }
    } finally {
      console.log([`■ Vergleichspaar ${pair.name}`, ...report].join('\n'))
    }
  })
}
