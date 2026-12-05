# Coding Standards

Regeln für das Review (`/code-review`). Jede Regel braucht ein Urteil; was sich mechanisch prüfen lässt, gehört in `npm run lint` oder einen Test. Begriffe nach `GLOSSARY.md`, Druckbild nach `docs/rpdasc00-format.md`.

## Import (`src/parser/`)

**Ableitungen einmal je Objekt, nicht je Druck.** RPDASC00 druckt ein Unterschema oder eine PCR bei jedem Aufruf neu: Im echten D000 stehen 122.574 gedruckte PCR-Zeilen für 7.677 eindeutige. Alles, was aus einem Objekt abgeleitet wird (Entscheidungsbaum, Klammern, Querverweis-Index, Aufrufe), entsteht einmal auf dem zusammengeführten Objekt bzw. Stand. Prüfen: Läuft die neue Ableitung in einer Funktion, die je gedrucktem Block aufgerufen wird, und wird das Ergebnis beim Zusammenführen wieder verworfen?

**Leistung an echten Mengen messen.** Ein neuer oder geänderter Importschritt nennt im PR die Zeit von `npm run accept:real` für D000 vorher und nachher. Der synthetische Leistungstest bildet die Nachdrucke nicht vollständig ab.
