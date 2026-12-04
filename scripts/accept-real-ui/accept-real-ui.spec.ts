/**
 * Abnahme mit echten Exporten, Sichtprüfung: `npm run accept:real:ui`.
 *
 * Lädt jede Datei in `fixtures/private/` (gitignored, nie committen) einzeln in die laufende
 * App und macht Screenshots fester Ansichten, je hell und dunkel in 1440 und 375 px Breite.
 * Welche Schema/PCR eine Ansicht zeigt, kommt aus dem Stand des Imports (plan.ts); angesteuert
 * wird über die Oberfläche. Die Bilder landen in `accept-screenshots/` (gitignored), die Pfade
 * stehen am Ende des Laufs. Nach jedem Bild sucht die Überlauf- und Überlagerungserkennung (layout.ts)
 * nach Text, der über seinen Platz läuft; Treffer werden aufgelistet, lassen den Lauf aber nicht
 * scheitern. Die Bilder bewertet der Mensch.
 * Ohne Dateien wird der Lauf übersprungen.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type Locator, type Page } from '@playwright/test'
import { emptyStand } from '@/model/stand'
import { addExport } from '@/parser'
import { viewChecks, type Shot } from './checks'
import { privateExports, SCREENSHOT_DIR } from './paths'
import { planViews, screenshotFile, THEMES, WIDTHS, type ViewPlan } from './plan'
import { choose, details, diagnosesList, diagram, expandFirstLevel, loadExport, main, setTheme, showDiagnoses, waitForToasts } from './ui'

const exports = privateExports()

// Playwright fails a run without tests, so an empty fixtures/private/ gets one skipped test.
if (exports.length === 0) test.skip('accept:real:ui: keine Exporte in fixtures/private/', () => {})

/** Brings the view up in the UI and returns the part of the page it is about. */
async function show(page: Page, plan: ViewPlan): Promise<Locator> {
  if ('skipped' in plan) throw new Error(`${plan.view} skipped`)
  // „Start nach dem Import“ shows the import summary; the other views come without it.
  if (plan.view !== 'start') await waitForToasts(page)
  switch (plan.view) {
    case 'start':
      return page.locator('body')
    case 'hauptschema-aufgeklappt':
      await expandFirstLevel(page)
      return diagram(page)
    case 'schema-details':
      await choose(page, 'Schemen', plan.schema)
      return details(page)
    case 'pcr-details':
      await choose(page, 'PCRs', plan.pcr)
      return details(page)
    case 'pcr-aufrufbaum':
      await choose(page, 'PCRs', plan.pcr)
      return main(page)
    case 'diagnosen':
      await showDiagnoses(page)
      return diagnosesList(page)
  }
}

/**
 * Takes the screenshot of one view in one theme and width and runs the checks on it.
 * Wide: the viewport as a person sees it. Narrow: the columns are stacked, so the part
 * the view is about, completely.
 */
async function capture(shot: Omit<Shot, 'file'>): Promise<string[]> {
  const file = join(SCREENSHOT_DIR, screenshotFile(shot.exportName, shot.view, shot.theme, shot.width))
  const options = { path: file, animations: 'disabled' } as const
  if (shot.width < 768 && shot.view !== 'start') await shot.target.screenshot(options)
  else await shot.page.screenshot(options)
  const findings: string[] = []
  for (const check of viewChecks) findings.push(...(await check({ ...shot, file })))
  return findings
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
    const report: string[] = plans.flatMap((p) => ('skipped' in p ? [`  übersprungen: ${p.view} (${p.skipped})`] : []))

    for (const width of WIDTHS) {
      await loadExport(page, path, width)
      for (const plan of plans) {
        if ('skipped' in plan) continue
        const target = await test.step(`${width}px ${plan.view}`, () => show(page, plan))
        for (const theme of THEMES) {
          await setTheme(page, theme)
          const findings = await capture({ page, target, exportName: name, view: plan.view, theme, width })
          report.push(...findings.map((f) => `  ${plan.view} ${theme} ${width}px: ${f}`))
        }
      }
    }
    console.log([`■ ${name}`, ...report].join('\n'))
  })
}
