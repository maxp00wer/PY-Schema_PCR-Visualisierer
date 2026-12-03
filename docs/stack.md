# Stack

> Die Software Factory liest diese Datei vor jeder Architektur-, Build- und QA-Phase und hält sich daran.

- **Sprache / Laufzeit:** TypeScript (strict) / Node 22 LTS (nur Build und Tests, die App läuft im Browser)
- **Framework:** Vite + React (Single-Page-App, kein Server-Rendering)
- **Oberfläche:** Tailwind CSS v4 + shadcn/ui; Diagramme mit React Flow (`@xyflow/react`), Layout des Ablaufdiagramms selbst berechnet (kein dagre, ADR 0003)
- **Datenhaltung:** keine Server-Datenhaltung. Eingelesene Dateien liegen nur im Arbeitsspeicher des Browsers. Später (P2) optional IndexedDB.
- **Login:** keins
- **Tests:** Vitest (Unit, v. a. Parser) + Playwright 1.65.0 (E2E, Chromium; Version muss zum Factory-Image passen)
- **Paketmanager:** npm
- **Hosting:** GitHub Pages (statischer Build aus `dist/`)
- **Stack-Packs:** keine (Konventionen stehen unten)

## Konventionen

### Struktur
- `src/parser/`: RPDASC00-Parser, **reines TypeScript ohne React/DOM**. Eingabe: Text, Ausgabe: Modell + Liste der Diagnosen (unbekannte Zeilen mit Zeilennummer). Nichts wird still verworfen.
- `src/model/`: Domänentypen (Schema, Schemazeile, PCR, PCR-Zeile, Funktion, Operation, Lohnart, Querverweis-Index)
- `src/features/<feature>/`: UI und Logik je Feature (z. B. `import`, `schema-graph`, `pcr-view`, `xref`)
- `src/components/ui/`: shadcn/ui-Bausteine. `src/components/`: geteilte eigene Komponenten
- `src/lib/`: allgemeine Hilfen. `src/i18n/de.ts`: **alle** Oberflächentexte, keine Texte hart im JSX
- `fixtures/rpdasc00/`: Testdaten (synthetisch oder anonymisiert, nie echte Kundenschemen)
- `tests/e2e/`: Playwright-Tests, Dateiname mit PROJ-ID (`PROJ-1-import.spec.ts`)

### Regeln
- Für Standard-Elemente immer shadcn/ui (`npx shadcn@latest add <name> --yes`). Styling nur mit Tailwind, keine Inline-Styles, keine CSS-Module (Ausnahme: React-Flow-Basis-CSS).
- **Keine Netzwerkzugriffe zur Laufzeit:** keine Uploads, kein Tracking, keine externen Fonts/CDNs (Fonts über `@fontsource`).
- Dateien über File-API / Drag & Drop lesen. Kodierung UTF-8, Fallback Windows-1252 (SAP-GUI-Downloads).
- Kein Router mit Pfaden (GitHub Pages). Falls Navigation nötig: Hash-Routing. Vite `base: './'`.
- Code, Bezeichner, Commits auf Englisch. SAP-Fachbegriffe im Original (Lohnart → `wageType`, PCR → `pcr`).
- Unit-Tests neben der Quelldatei (`*.test.ts`). Jede Parser-Regel hat einen Test mit Fixture-Auszug.
- Performance: Ein D000-Export (mehrere tausend Zeilen) wird in < 1 s geparst. Große Graphen werden nur für aufgeklappte Knoten gerendert.

## Umgebungsvariablen
Keine.

## Befehle
Stehen in `.factory/setup.json` (install, dev, preview, checks: lint, typecheck, test, e2e, build).
