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

## Entscheidungsbaum einer PCR

RPDASC00 druckt den Entscheidungsbaum nicht als Baum. Er ergibt sich aber eindeutig aus Lohnart und Variablenargument. Bestätigt wurde das am echten D000-Export (04.12.2026): Alle 122.574 PCR-Zeilen folgen der Regel, ohne Ausnahme.

- Das **Variablenargument** besteht aus Ergebnissen, getrennt durch je ein Leerzeichen. Ein Ergebnis ist 1–4 Zeichen lang (`1`, `*`, `=`, `X*`, `***`, `/108`). Unterhalb der Lohnart gibt es höchstens 4 Ergebnisse, also 4 Entscheidungsebenen.
- **Elternknoten:** derselbe Knoten (PCR, ESG, Lohnart) mit dem Variablenargument ohne das letzte Ergebnis. Bei leerem Variablenargument ist das der Knoten der Lohnart.
- Ein Knoten mit Kindern endet mit einer Entscheidungsoperation, meist mit Zeilentyp `D` (`VWTCL 71`, `AMT?0`, `CMPER`, `APPL`, `PPPAR E` …). Das letzte Ergebnis eines Kindes ist sein Ausgang dieser Operation.
- Eine Zeile mit **Folgenummer** (`1`, `2`, `A` …, Spalte 17) setzt die Operationen der Zeile davor fort. Gemeint ist die Zeile mit gleicher ESG, Lohnart und gleichem Variablenargument. Ihre erste Zeile hat keine Folgenummer. Ein Knoten hat höchstens 16 Zeilen.
- Die Zeilen eines Knotens stehen immer zusammen. Die Reihenfolge ist die Sortierung von T52C5 (Lohnart, Variablenargument, Folgenummer).
- Zeilentyp: `D` heißt Entscheidung, `P` steht bei `PCY`, `Z` meist bei `GCY`.

```
D0142****         DVWTCL 71
D0142****1        DADDWT *   ELIMI *   RESET RA  AMT*TSSOLLAMT?0
D0142****1 *      DPPPAR E
D0142****1 * *    DPPPAR A
D0142****1 * * A   AMT/TSDIVIADDWT /266
D0142****1 =                                                 DIVISION DURCH NULL
```

So liest sich das (PCR `D014`, ESG `2`, Lohnart `****`):

- Der Knoten der Lohnart entscheidet mit `VWTCL 71`.
- Bei Ergebnis `1` folgen `ADDWT *`, `ELIMI *` und `RESET RA`. Danach `AMT*TSSOLL` und die Entscheidung `AMT?0`.
- Darunter `1 *` (sonst) mit `PPPAR E`, dann `1 * *` mit `PPPAR A`, dann `1 * * A`.
- Bei `1 =` hat der Knoten nur einen Kommentar.

## Aufruf per `PCY`/`GCY`

Aufbau des 10-Zeichen-Operationsfelds:

| Stelle | Inhalt |
|---|---|
| 0–2 | `PCY` oder `GCY` |
| 3 | Kennzeichen: leer oder `G` |
| 4–7 | aufgerufene PCR, ohne Leerzeichen am Ende |
| 8 | Zusatzzeichen: leer, `*` oder Buchstabe |

Beispiele: Aus `GCY X312*` wird `X312`, aus `PCY DV25A` wird `DV25` und aus `GCYGD005B` wird `D005`.

## PCRs ohne Aufrufzeile

Nicht jede gedruckte PCR wird im Export aufgerufen. Im echten D000 (gemessen 15.12.2026) haben 4 von 494 PCRs keinen Aufrufer, weder in einer Schemazeile noch per `PCY`/`GCY`. Sie stehen bei jedem Nachdruck an derselben Stelle: `XW01` und `XW02` hinter `XW0`, `X017` und `X018` hinter `X115`. Wer aus Aufrufen ableitet, was zu einem Stand gehört, muss diesen Fall eigens behandeln (Vergleich: `GLOSSARY.md`, „Nicht vergleichbar“).

## Offen

- Wodurch druckt RPDASC00 die PCRs ohne Aufrufzeile mit? **Vermutung, nicht bestätigt:** Sie sind im Customizing eingetragen, etwa als Regel einer Durchschnittsberechnung (`XW01` und `X017` enthalten `MEANV REL`).
- Was bedeuten der Zeilentyp `*`, das nachgestellte `*` hinter der letzten Operation, das Kennzeichen `G` und das Zusatzzeichen bei `PCY`/`GCY`? Der Import liest sie und behält sie im Rohtext, deutet sie aber nicht.
- **Vermutung, nicht bestätigt:** Das Zusatzzeichen bei `PCY`/`GCY` ist die ESG, mit der die aufgerufene PCR läuft. Beispiel aus dem echten D000 (05.12.2026): `D0143****1 * N    ZGCY D014A` ruft `D014` auf, und `D014` hat einen eigenen ESG-Block `A` (`D014A****  DPPPAR E`). Bestätigen ließe sich das an der SAP-Dokumentation zu `PCY`/`GCY` oder an weiteren Aufrufen, deren Zusatzzeichen eine ESG der aufgerufenen PCR ist.
- Nummeriert SAP die folgenden Schemazeilen neu, wenn in PE01 eine Zeile eingefügt wird, oder bleiben die Nummern stehen (Lücken wie `011` sprechen eher dafür)? Wichtig für den Vergleich (ADR 0005), zu prüfen an einem echten Paar aus zwei Ständen.
- Wie sieht das Selektionsbild von RPDASC00 aus (Feldnamen für Schema, Unterschemen und Rechenregeln auflösen)? Nicht an einem System geprüft, die Export-Anleitung auf der Startseite nennt deshalb bewusst keine Feldnamen. Ergänzen, sobald jemand mit SAP-Zugang es bestätigt.
