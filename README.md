# Schema-Lupe

Abrechnungsschemen und Personalrechenregeln (PCR) lesbar machen, für SAP HCM, ohne Klicken durch PE01/PE02.

- Liest RPDASC00-Exporte (Textdatei) **komplett im Browser**. Nichts wird hochgeladen, keine Systemverbindung, keine Personaldaten.
- Schema als Ablaufdiagramm, Unterschemen und PCR-Aufrufe aufklappbar
- Querverweise: Wo wird eine Lohnart verarbeitet? Welche PCR ruft welche Operation auf?

**App öffnen:** https://maxp00wer.github.io/Schema-Lupe/

Status: erste nutzbare Version. Import, Diagramm, PCR-Ansicht, Querverweise, Vergleich und Dokumentations-Export sind fertig; getestet bisher mit deutschen D000-Schemen. Roadmap in [features/INDEX.md](features/INDEX.md), Vision in [docs/PRD.md](docs/PRD.md).

## Entwickeln

```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # Unit-Tests (Vitest)
npx playwright install chromium && npm run e2e   # E2E (Playwright)
```

Stack und Konventionen: [docs/stack.md](docs/stack.md). Das Projekt läuft über die Software Factory, siehe [CLAUDE.md](CLAUDE.md).

## Lizenz

MIT. Schema-Lupe ist kein Produkt der SAP SE. SAP und SAP HCM sind Marken der SAP SE.
