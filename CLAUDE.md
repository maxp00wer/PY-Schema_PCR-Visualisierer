# Projekt-Karte

Dieses Projekt läuft über die **Software Factory**.

## Ablauf
1. `/factory-init`: einmal zu Beginn. Liest `docs/briefing.md`, legt Vision (`docs/PRD.md`), Stack (`docs/stack.md`), Design (`docs/design-system.md`) und Feature-Karte (`features/INDEX.md`) fest und richtet das Projekt-Grundgerüst ein.
2. Pro Feature `/grill-with-docs`: Zuerst `git fetch` und `origin/main` einmischen, dann das Feature im Gespräch klären. Dabei entstehen `GLOSSARY.md` und bei harten Entscheidungen ADRs in `docs/adr/`. Committen und nach `main` pushen: Die Factory zweigt von `main` ab und sieht die Doku sonst nicht.
3. Ändert die Spec, was Import, Ansichten oder Vergleich aus echten Exporten ergeben (Tabelle in `docs/abnahme.md`), vor `/to-spec` die Sollwerte am echten Export in eine `erwartet.json` schreiben, die `accept:real` prüft. `/to-spec` in derselben Sitzung (kein `/clear` davor): Die Spec wird ein GitHub-Issue mit Label `factory`. Die Factory prüft, zerlegt in Tickets, baut, testet und öffnet einen Pull Request.
4. Pull Request prüfen (inkl. Vorschau-Link) und mergen, danach `/retro`. Ändert der PR den Import, eine Ansicht oder den Vergleich, vor dem Merge lokal mit echten Exporten prüfen: `docs/abnahme.md`.

`/write-spec` und `/to-factory` gehören zum alten Workflow und werden hier nicht benutzt.

## Wo was liegt
- `docs/briefing.md`: Ausgangslage
- `docs/PRD.md`: Vision und Ziele
- `docs/stack.md`: Technik-Entscheidungen und Konventionen (verbindlich für die Factory)
- `docs/design-system.md`: Gestaltung
- `features/INDEX.md`: Feature-Karte (Specs liegen als GitHub-Issues mit Label `factory`)
- `GLOSSARY.md`, `docs/adr/`: Begriffe und Entscheidungen (aus `/grill-with-docs`)
- `docs/rpdasc00-format.md`: an echten Exporten bestätigtes Druckbild von RPDASC00. Lesen vor jeder Änderung am Import (`src/parser/`) oder an seinen Fixtures.
- `docs/abnahme.md`: Prüfung mit echten Exporten vor dem Merge (`accept:pr` für einen PR, `accept:real`, `accept:real:ui`, Vergleichspaare mit `erwartet.json`)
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
