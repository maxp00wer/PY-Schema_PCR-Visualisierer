# Features

> Zentrale Übersicht. `/factory-init` legt die Feature-Karte an, die Specs entstehen mit `/grill-with-docs` → `/to-spec` als GitHub-Issues. Den Stand zeigen die `factory:*`-Labels am Spec-Issue.

Nächste freie ID: PROJ-12

| ID | Feature | Spec |
|----|---------|------|
| PROJ-1 | RPDASC00-Import: Datei laden (Drag & Drop/Auswahl), Schemen + PCRs parsen, Inhaltsübersicht und Diagnosen (unbekannte Zeilen) | [#1](https://github.com/maxp00wer/Schema-Lupe/issues/1), Bug [#11](https://github.com/maxp00wer/Schema-Lupe/issues/11) |
| PROJ-2 | Schema-Ablaufdiagramm: Schema als Ablaufdiagramm, Unterschemen und PCR-Aufrufe aufklappbar | [#20](https://github.com/maxp00wer/Schema-Lupe/issues/20) |
| PROJ-3 | PCR-Detailansicht: Rechenregel lesbar mit ESG-/Lohnarten-Verzweigungen und Operationen | [#44](https://github.com/maxp00wer/Schema-Lupe/issues/44) |
| PROJ-4 | Querverweise & Suche: Lohnart → Fundstellen, Operation → PCRs, Sprung ins Diagramm/Detail | [#62](https://github.com/maxp00wer/Schema-Lupe/issues/62) |
| PROJ-5 | Vergleich zweier Stände (Standard vs. Kunde, vor/nach SP): Änderungsliste, Gegenüberstellung, Markierungen im Diagramm | [#80](https://github.com/maxp00wer/Schema-Lupe/issues/80) |
| PROJ-6 | Dokumentation als HTML/Markdown für Projektdoku und Übergaben: Startobjekt mit allem, was es aufruft, jedes Objekt einmal | [#104](https://github.com/maxp00wer/Schema-Lupe/issues/104) |
| PROJ-7 | Stände im Browser speichern und wieder öffnen (IndexedDB) |  |
| PROJ-8 | Weitere Importformate (PE01/PE02-Listendownload, SE16-Tabellen T52C0/T52C1/T52C5) |  |
| PROJ-9 | Operationen erklären: Kurzbeschreibung der Standardoperationen als Tooltip in PCR-Ansicht und Querverweisen |  |
| PROJ-10 | Dokumentation eines Vergleichs: Änderungsliste und Gegenüberstellung als Markdown/HTML (aus PROJ-5 und PROJ-6 ausgegliedert) |  |
| PROJ-11 | Einstieg für neue Besucher: Beispiel laden und vergleichen, Direktlink, Export-Anleitung, Feedback-Adresse | [#117](https://github.com/maxp00wer/Schema-Lupe/issues/117) |

**Bau-Reihenfolge:**
- **P0 (MVP, bis 01.01.2027):** PROJ-1 → PROJ-2 → PROJ-3 → PROJ-4 (PROJ-2 und PROJ-3 brauchen PROJ-1; PROJ-4 braucht PROJ-1 und verlinkt in PROJ-2/PROJ-3)
- **P1:** PROJ-5 (braucht PROJ-1, PROJ-2) → PROJ-6 (braucht PROJ-2, PROJ-3)
- **P2:** PROJ-7 (braucht PROJ-1) · PROJ-8 (braucht PROJ-1) · PROJ-9 (braucht PROJ-3) · PROJ-10 (braucht PROJ-5, PROJ-6) · PROJ-11 (braucht PROJ-5, PROJ-6; vor der Bekanntmachung)

