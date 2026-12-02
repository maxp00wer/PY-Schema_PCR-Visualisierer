# Der Import liefert das vollständige Modell als einzigen Vertrag

Der RPDASC00-Import (PROJ-1) zerlegt Exporte vollständig. Das umfasst Schemazeilen samt Klammern, PCRs bis zu den einzelnen Operationen sowie den Querverweis-Index für Aufrufe, Operationen und Lohnarten. Dieses Modell ist der einzige Vertrag für Diagramm, PCR-Ansicht, Querverweise und den späteren Diff. Die Folge-Features stellen nur dar und lesen den Export nie selbst. Die Factory baut die Features einzeln, und ein zweiter Parser würde früher oder später vom ersten abweichen.

Aufrufe werden **strukturell** erkannt: RPDASC00 druckt Unterschemen und PCRs direkt hinter der aufrufenden Schemazeile, und ihr Name steht in einem Parameter dieser Zeile. Eine Liste bekannter Funktionen ergänzt das nur, um Aufrufe zu erkennen, deren Ziel nicht gedruckt wurde (fehlende Objekte). Allein auf eine feste Funktionsliste setzen wir bewusst nicht. Schon ein einziger Kundenexport nutzt rund 20 verschiedene PCR-aufrufende Funktionen, und kundeneigene Funktionen wären mit so einer Liste nie vollständig.

## Considered Options

- **Jedes Feature parst selbst, was es braucht:** abgelehnt, weil sich die Darstellungen dann widersprechen können und jede Parser-Korrektur mehrfach gemacht werden muss.
- **Aufrufe nur über eine Funktionsliste erkennen:** abgelehnt, weil Aufrufe über unbekannte oder kundeneigene Funktionen still verloren gingen.

## Consequences

- PROJ-1 ist größer als ein reiner Datei-Import. PROJ-2 bis PROJ-4 bauen dafür nur noch Oberflächen.
- Fehlt dem Modell etwas, wird es im Import ergänzt, nicht im Feature.
- Die strukturelle Erkennung hängt am Druckbild von RPDASC00. Weitere Importformate (PROJ-8) brauchen deshalb eigene Regeln, um Aufrufe zu erkennen.
