# Features

> Zentrale Übersicht. `/factory-init` legt die Feature-Karte an, die Specs entstehen mit `/grill-with-docs` → `/to-spec` als GitHub-Issues, die Factory pflegt den Status.

Nächste freie ID: PROJ-9

| ID | Feature | Status | Ordner |
|----|---------|--------|--------|
| PROJ-1 | RPDASC00-Import: Datei laden (Drag & Drop/Auswahl), Schemen + PCRs parsen, Inhaltsübersicht und Diagnosen (unbekannte Zeilen) | Roadmap | |
| PROJ-2 | Schema-Ablaufdiagramm: Schema als Graph, Unterschemen und PCR-Aufrufe aufklappbar | Roadmap | |
| PROJ-3 | PCR-Detailansicht: Rechenregel lesbar mit ESG-/Lohnarten-Verzweigungen und Operationen | Roadmap | |
| PROJ-4 | Querverweise & Suche: Lohnart → Verarbeitungsstellen, Operation → PCRs, Sprung ins Diagramm/Detail | Roadmap | |
| PROJ-5 | Diff zwischen zwei Ständen (Standard vs. Kunde, vor/nach SP) | Roadmap | |
| PROJ-6 | Export als Markdown/HTML für Projektdoku und Übergaben | Roadmap | |
| PROJ-7 | Stände im Browser speichern und wieder öffnen (IndexedDB) | Roadmap | |
| PROJ-8 | Weitere Importformate (PE01/PE02-Listendownload, SE16-Tabellen T52C0/T52C1/T52C5) | Roadmap | |

**Bau-Reihenfolge:**
- **P0 (MVP, bis 01.01.2027):** PROJ-1 → PROJ-2 → PROJ-3 → PROJ-4 (PROJ-2 und PROJ-3 brauchen PROJ-1; PROJ-4 braucht PROJ-1 und verlinkt in PROJ-2/PROJ-3)
- **P1:** PROJ-5 (braucht PROJ-1, PROJ-2) → PROJ-6 (braucht PROJ-2, PROJ-3)
- **P2:** PROJ-7 (braucht PROJ-1) · PROJ-8 (braucht PROJ-1)

**Status:** Roadmap (geplant) → Planned (Spec fertig) → Architected → In Progress → In Review → Approved (QA bestanden) → Deployed
