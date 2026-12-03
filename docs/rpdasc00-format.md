# Druckbild von RPDASC00 (Download-Variante „unkonvertiert“)

Diese Datei ist die Referenz für alles, was der Import liest. Jede Angabe ist an echten Exporten bestätigt (deutsche Abrechnung, Hauptschema `D000`, 156.000 Zeilen, 03.12.2026), sofern sie nicht unter **Offen** steht. Wer am Druckbild etwas Neues entdeckt, trägt es hier ein und legt ein synthetisches Fixture dafür an. Prüfen lässt sich das mit `npm run accept:real`, das alle Exporte in `fixtures/private/` einliest.

Spalten sind **0-basiert**.

## Datei

- Gespeichert wird in der SAP GUI über *Liste → Exportieren → Lokale Datei → unkonvertiert*. Die Kodierung ist Windows-1252, die Zeilenenden sind CRLF.
- „Text mit Tabulatoren“ wird abgelehnt, siehe [ADR 0002](adr/0002-nur-unkonvertierte-download-variante.md).
- Eine Zeile ist höchstens 80 Zeichen lang. Längere Schematexte schneidet RPDASC00 in Spalte 80 ab.
- Es gibt diese Zeilenarten:
  - Kopfzeile: Datum, Titel, Seitennummer, z. B. `02.12.2026  Aufbereitung von Schemen und Zyklen ...  1`. Sie wiederholt sich je Seite.
  - Trennlinie: 80 `-`
  - Leerzeilen
  - Schemazeilen
  - PCR-Zeilen

## Reihenfolge

- RPDASC00 druckt Unterschemen und PCRs **direkt hinter der aufrufenden Schemazeile** und danach geht das aufrufende Schema weiter. Wird ein Unterschema oder eine PCR mehrfach aufgerufen, wird es bei jedem Aufruf erneut gedruckt. Inhaltsgleiche Wiederholungen sind normal.
- Ein Export ohne Auflösung enthält nur das Schema selbst. Seine Aufrufe zeigen dann auf fehlende Objekte.
- Jede **ESG** einer PCR steht als eigener Block, getrennt durch Trennlinien. `D010` erscheint z. B. als Blöcke mit den ESG `*`, `1`, `2` und `3`. Erst alle Blöcke zusammen ergeben die PCR.

## Schemazeile

| Spalten | Feld |
|---|---|
| 0–3 | Schema, bis zu 4 Zeichen |
| 5–7 | Zeilennummer, 3 Ziffern. Lücken (z. B. `011` fehlt) sind normal. |
| 9–13 | Funktion |
| 15, 20, 25, 30 | Par1–Par4, je 4 Zeichen. Ein `*` in Par4 ist ein Parameter (`DTB0 009 PZL DBM0 P80 NOAB *`). |
| 35 | Ausführungskennzeichen: `*` = deaktiviert |
| ab 39 | Text, kann mit Leerzeichen eingerückt sein |

**Klammern:** Ein deaktiviertes `IF` (bzw. `ELSE`) mit aktivem `ENDIF` ist SAP-Standard und kein Fehler:

```
DTGZ 014 IF         PDC            *   If BDE aktiv in der laufenden Periode
DTGZ 018 ELSE                      *   BDE nicht aktiv
DTGZ 024 ENDIF                         End of PDC activ
```

## PCR-Zeile

| Spalten | Feld |
|---|---|
| 0–3 | PCR-Name, bis zu 4 Zeichen, rechts mit Leerzeichen aufgefüllt (`XW3 `) |
| 4 | ESG (`*` = alle) |
| 5–8 | Lohnart (`****`, `/101`, …) |
| 9–16 | Variablenargument |
| 17 | Folgenummer |
| 18 | Zeilentyp: leer, `D`, `P`, `Z` oder `*` |
| ab 19 | Operationen in Feldern zu je 10 Zeichen, höchstens 6, also bis Spalte 78 |

- **Kurze Zeilen:** Eine PCR-Zeile endet früher, wenn die hinteren Felder leer sind, ist aber mindestens 9 Zeichen lang (Name, ESG, Lohnart). Sie ist ein Knoten des Entscheidungsbaums ohne Operationen. Manche PCRs bestehen nur aus solchen Zeilen.
  ```
  DFR4*/5R4
  D02B*****N
  DOV34*****
  ```
- **Nachgestelltes `*`:** Ein einzelnes `*` direkt hinter der letzten Operation ist keine Operation (auch in Spalte 79). Danach kann ein Kommentar folgen.
  ```
  D0101****1         ADDWT *   ELIMI Z   ZERO= N   ADDWT /001*
  DBLK*****          ADDWT *   DBAU MI-12*           BEITRAEGE NACH IT0012 DES MA
  ```
- **Kommentar:** Ein Operationsfeld, das mit einem Leerzeichen oder `"` beginnt, leitet den Kommentar ein. Der Kommentar läuft bis zum Zeilenende.
- **Operationen** werden am Feldanfang erkannt, der längste Name gewinnt (`ADDWTE` vor `ADDWT`). Deutsche Länderoperationen beginnen mit `D` (`DATZ`, `DSVZR`, `DBAU`, …). Die Liste der bekannten Operationen steht in `src/parser/operations.ts`.

## Aufruf per `PCY`/`GCY`

Aufbau des 10-Zeichen-Operationsfelds:

| Stelle | Inhalt |
|---|---|
| 0–2 | `PCY` oder `GCY` |
| 3 | Kennzeichen: leer oder `G` |
| 4–7 | aufgerufene PCR, ohne Leerzeichen am Ende |
| 8 | Zusatzzeichen: leer, `*` oder Buchstabe |

Beispiele: Aus `GCY X312*` wird `X312`, aus `PCY DV25A` wird `DV25` und aus `GCYGD005B` wird `D005`.

## Offen

- Was bedeuten der Zeilentyp `*`, das nachgestellte `*` hinter der letzten Operation, das Kennzeichen `G` und das Zusatzzeichen bei `PCY`/`GCY`? Der Import liest sie und behält sie im Rohtext, deutet sie aber nicht.
