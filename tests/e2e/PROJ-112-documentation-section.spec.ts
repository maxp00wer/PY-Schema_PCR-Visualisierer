/**
 * HTML-Dokumentation in `accept:real:ui` an belasteten Stellen (#112), hier ohne echte Exporte: dieselbe Aufnahme,
 * die `accept:real:ui` für Schema und PCR mit den meisten Zeilen macht, auf einer synthetischen Fixture. Die Seite
 * steht am Abschnitt des Objekts: Zu sehen ist die Schematabelle bzw. die PCR, nicht Kopf und Inhaltsverzeichnis.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator } from '@playwright/test'
import { captureView } from '../../scripts/accept-real-ui/capture.ts'
import { findLayoutProblems } from '../../scripts/accept-real-ui/layout.ts'
import { loadExport, openDocumentationHtml, showDocumentationSection, waitForToasts } from '../../scripts/accept-real-ui/ui.ts'

const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/rpdasc00/${name}`, import.meta.url))

// xref-search: in the Dokumentation of ZX00, ZX00 is the schema (7 lines) and ZXM2 the PCR (27 lines) with the most lines.
// The body of the section: the Schema-Tabelle, or the Fall-Baum of the PCR (the list after its Kopf).
const SECTIONS = [
  { anchor: 'schema-ZX00', title: 'Schema ZX00', body: (section: Locator) => section.getByRole('table') },
  { anchor: 'pcr-ZXM2', title: 'PCR ZXM2', body: (section: Locator) => section.getByRole('list').nth(1) },
]

for (const width of [1440, 375])
  for (const { anchor, title, body } of SECTIONS)
    test(`${width}px: the opened HTML file is scrolled to ${title}, without Kopf and Inhaltsverzeichnis`, async ({ page }, testInfo) => {
      const dir = mkdtempSync(join(tmpdir(), 'proj-112-'))
      try {
        await loadExport(page, fixture('xref-search.fixed.txt'), width)
        await waitForToasts(page)
        const html = await openDocumentationHtml(page, 'ZX00', join(dir, 'ZX00.html'))
        const section = await showDocumentationSection(html, anchor)

        await expect(section.getByRole('heading', { level: 2, name: title, exact: true })).toBeInViewport()
        await expect(body(section)).toBeInViewport()
        await expect(html.getByRole('heading', { level: 1 })).not.toBeInViewport()
        await expect(html.getByRole('navigation')).not.toBeInViewport()

        // The picture as accept:real:ui takes it (the viewport) leaves the page where it is.
        await captureView(html, section, testInfo.outputPath(`${anchor}-${width}.png`), { viewport: true })
        await expect(section.getByRole('heading', { level: 2, name: title, exact: true })).toBeInViewport()
        // The check accept:real:ui runs on the section: the fixture's section lays out without Überlauf or Überlagerung.
        expect(await findLayoutProblems(section)).toEqual([])
        await html.close()
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
