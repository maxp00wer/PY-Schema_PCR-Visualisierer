# Projekt-Karte

Dieses Projekt läuft über die **Software Factory**.

## Ablauf
1. `/factory-init`: einmal zu Beginn. Liest `docs/briefing.md`, legt Vision (`docs/PRD.md`), Stack (`docs/stack.md`), Design (`docs/design-system.md`) und Feature-Karte (`features/INDEX.md`) fest und richtet das Projekt-Grundgerüst ein.
2. Pro Feature `/grill-with-docs`: Feature im Gespräch klären. Dabei entstehen `GLOSSARY.md` und bei harten Entscheidungen ADRs in `docs/adr/`. Committen und nach `main` pushen: Die Factory zweigt von `main` ab und sieht die Doku sonst nicht.
3. `/to-spec` in derselben Sitzung (kein `/clear` davor): Die Spec wird ein GitHub-Issue mit Label `factory`. Die Factory prüft, zerlegt in Tickets, baut, testet und öffnet einen Pull Request.
4. Pull Request prüfen (inkl. Vorschau-Link) und mergen, danach `/retro`. Vor dem Merge mit den echten Exporten in `fixtures/private/` prüfen (nur lokal): Ändert der PR den Import, `npm run accept:real`; ändert er eine Ansicht, `npm run accept:real:ui` und die Screenshots in `accept-screenshots/` ansehen. Vergleichspaare (PROJ-5) liegen in `fixtures/private/vergleich/<name>/ausgang/*.txt` und `…/vergleich/*.txt`: `accept:real` gibt je Paar eine Vergleichsbilanz aus (Objekte je Änderungsart, geänderte/neue/entfernte Zeilen bzw. Fälle, „Änderungen darunter“ am Hauptschema, Rechenzeit; scheitert über 1 s), `accept:real:ui` macht Screenshots von Änderungsliste, Diagramm und Gegenüberstellungen.

`/write-spec` und `/to-factory` gehören zum alten Workflow und werden hier nicht benutzt.

## Wo was liegt
- `docs/briefing.md`: Ausgangslage
- `docs/PRD.md`: Vision und Ziele
- `docs/stack.md`: Technik-Entscheidungen und Konventionen (verbindlich für die Factory)
- `docs/design-system.md`: Gestaltung
- `features/INDEX.md`: Feature-Karte (Specs liegen als GitHub-Issues mit Label `factory`)
- `GLOSSARY.md`, `docs/adr/`: Begriffe und Entscheidungen (aus `/grill-with-docs`)
- `docs/rpdasc00-format.md`: an echten Exporten bestätigtes Druckbild von RPDASC00. Lesen vor jeder Änderung am Import (`src/parser/`) oder an seinen Fixtures.
- `.factory/setup.json`: wie installiert, gestartet und geprüft wird
- `.factory/Dockerfile` (optional): zusätzliche Werkzeuge für die Factory, falls der Stack nicht auf Node läuft

## Regeln
- Erst die Spec, dann die Umsetzung. Kein Feature ohne Spec-Issue aus `/to-spec`.
- Commits: `typ(PROJ-X): Beschreibung`

## Agent skills

### Issue tracker

GitHub Issues dieses Repos (über `gh`); `factory`/`factory:*`-Labels gehören der Software Factory. See `docs/agents/issue-tracker.md`.

### Triage labels

Standard-Labels, nur `ready-for-agent` heißt hier `factory` (startet die Software Factory). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` im Repo-Root. See `docs/agents/domain.md`.
