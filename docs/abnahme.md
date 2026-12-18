# Abnahme mit echten Exporten

Vor dem Merge, nur lokal: Die Factory hat keine echten Exporte und prüft nur mit synthetischen Fixtures. Geprüft wird der gepushte Stand des PRs, normalerweise mit `npm run accept:pr -- <Nummer>` (siehe unten). `fixtures/private/` (gitignored, nie committen) finden die Skripte auch in einem Worktree automatisch im Haupt-Checkout.

| Der PR ändert | Befehl | Fertig, wenn |
|---|---|---|
| Import | `npm run accept:real` | Bilanz je Export geprüft, Zeit für D000 nicht schlechter |
| Ansicht | `npm run accept:real:ui` | Screenshots der geänderten Ansichten angesehen, 1440 px und 375 px |
| Vergleich | beide | zusätzlich jedes Vergleichspaar grün gegen seine `erwartet.json` (beide Richtungen) |
| Dokumentation | beide | Dokumentationsbilanz grün, Sollwerte aus `dokumentation/erwartet.json` passend; Screenshots von Dialog und HTML-Datei angesehen |

`accept:pr` führt beide Befehle für den Stand des PRs aus. Die Screenshots und die HTML-Datei der Dokumentation liegen danach in `accept-screenshots/pr-<Nummer>/`, bei einem Lauf von `accept:real:ui` direkt im Checkout in `accept-screenshots/`.

## Einen Pull Request prüfen: `npm run accept:pr -- <Nummer>`

Aus einem beliebigen Checkout des Repos aufrufen, zum Beispiel `npm run accept:pr -- 92`. Der aufrufende Checkout behält Branch und Dateien. Das Skript:

1. prüft, dass `gh` installiert und angemeldet ist und der PR existiert. PRs aus einem Fork lehnt es ab, bevor es etwas holt oder installiert: Das Skript würde fremden Code lokal ausführen.
2. nennt PR-Nummer und geprüften Commit (`accept:pr: Pull Request #<Nummer>, Commit <SHA> (<Branch>)`).
3. holt den Kopf des PRs (`git fetch origin pull/<Nummer>/head`), prüft, dass er noch der von `gh` genannte Commit ist, und legt dafür einen losgelösten Worktree in einem frischen temporären Ordner (`accept-pr-…`) an.
4. führt dort `npm ci`, dann `npm run accept:real` und danach `npm run accept:real:ui` aus. Der zweite Lauf startet auch, wenn der erste rot ist. Schlägt `npm ci` fehl, läuft keiner von beiden.
5. kopiert die Screenshots (`*.png`) und die HTML-Datei der Dokumentation (`*.html`) nach `accept-screenshots/pr-<Nummer>/` im aufrufenden Checkout und meldet `Screenshots (<n>) und HTML-Dateien der Dokumentation (<m>) liegen in <Ordner>.` Eine frühere Fassung dieses Ordners wird ersetzt. Entsteht nichts davon, bleibt er unverändert (`Keine Screenshots entstanden; …`). Echte Exporte und andere Dateien werden nicht kopiert.
6. entfernt Worktree und temporären Ordner, auch nach einem Fehler oder Abbruch mit Strg+C, auch während `git worktree add` (danach `git worktree prune`). Nach Strg+C beendet es zuerst den laufenden Befehl (z. B. `npm ci`) und wartet auf sein Ende, bevor es löscht. Lässt sich der temporäre Ordner trotzdem nicht entfernen, nennt eine Warnung den Pfad. Das Ergebnis des Laufs ändert sie nicht.
7. nennt am Ende noch einmal PR-Nummer und Commit und das Ergebnis beider Läufe (auch wenn `git fetch` oder der Worktree fehlschlägt), jeweils `grün`, `rot (Exit-Code n)` oder `nicht gelaufen`, dann `Ergebnis: beide Läufe grün.` oder `Ergebnis: nicht grün.`

**Exit-Code:** 0 nur, wenn beide Läufe grün sind. 1 bei einem roten oder nicht gelaufenen Lauf und bei jedem Abbruch vor den Läufen (Nummer fehlt, PR nicht gefunden, Fork, `gh` nicht angemeldet, `git fetch` oder Worktree fehlgeschlagen, PR inzwischen neu gepusht) sowie nach einem unerwarteten Fehler (`Unerwarteter Fehler: …`; aufgeräumt wird trotzdem). 130 nach Strg+C (`Abgebrochen (Strg+C).`).

**Port:** `accept:real:ui` nutzt sonst Port 4183 und verwendet einen Server, der dort schon läuft, wieder. Unter `accept:pr` würde das fremden Code prüfen. Deshalb setzt `accept:pr` `ACCEPT_UI_FRESH_SERVER=1`: Playwright startet immer den Dev-Server des Worktrees und schlägt fehl, statt einen fremden zu prüfen. Als belegt gilt 4183, wenn dort auf 127.0.0.1 oder ::1 schon etwas lauscht (ohne IPv6 nur 127.0.0.1). Ist 4183 belegt, nimmt es einen freien Port (`ACCEPT_UI_PORT`) und meldet `Port 4183 ist belegt (läuft dort schon ein Server?). accept:real:ui nutzt stattdessen Port <n>.` Findet es keinen, läuft `accept:real:ui` nicht und gilt als rot.

**Abbruch vor den Läufen**, jeweils mit Exit-Code 1:

- `Die Nummer des Pull Requests fehlt. Aufruf: npm run accept:pr -- <Nummer>`
- ``gh ist nicht angemeldet. Bitte zuerst `gh auth login` ausführen.``
- `Pull Request #<Nummer> nicht gefunden (gh: …).`
- `Pull Request #<Nummer> kommt aus einem Fork (<Besitzer>) und wird nicht geprüft: Das Skript würde fremden Code lokal ausführen.`
- `Der Kopf von Pull Request #<Nummer> konnte nicht geholt werden (git fetch: …).`
- `Pull Request #<Nummer> hat inzwischen einen neuen Stand (<neuer SHA> statt <SHA>). Bitte accept:pr erneut starten.` Der PR wurde zwischen der Abfrage bei `gh` und `git fetch` neu gepusht; ein neuer Aufruf prüft den neuen Stand.
- `Der Worktree für Commit <SHA> konnte nicht angelegt werden (git: …).`

Nach den letzten drei folgt noch die Schlusszeile mit `accept:real: nicht gelaufen` und `accept:real:ui: nicht gelaufen`.

### Ohne `accept:pr`

Nur falls das Skript nicht nutzbar ist: den Kopf des PRs von Hand in einen eigenen Worktree auschecken (`git fetch origin pull/<Nummer>/head` und `git worktree add --detach <Ordner> FETCH_HEAD`), dort `npm ci`, `npm run accept:real` und `npm run accept:real:ui` ausführen und danach `git worktree remove <Ordner>`. Vorher prüfen, dass die Befehle wirklich im Worktree laufen und nicht im alten Checkout. Läuft schon ein Server auf Port 4183, prüft `accept:real:ui` diesen. Dann `ACCEPT_UI_PORT` auf einen freien Port setzen und zusätzlich `ACCEPT_UI_FRESH_SERVER=1`, damit Playwright den Dev-Server des Worktrees startet statt einen laufenden wiederzuverwenden, etwa `ACCEPT_UI_PORT=4190 ACCEPT_UI_FRESH_SERVER=1 npm run accept:real:ui`.

## Vergleichspaare

Ein Paar liegt in `fixtures/private/vergleich/<name>/`: Ausgangsstand in `ausgang/*.txt`, Vergleichsstand in `vergleich/*.txt`, Sollwerte in `erwartet.json`.

### Sollwerte: `erwartet.json`

Die Werte entsprechen `objects` und `counts` aus `compareBalance` (`scripts/accept-real/compare-balance.ts`) für die Richtung Ausgangsstand → Vergleichsstand. Alle Schlüssel sind Pflicht, andere sind nicht erlaubt, jeder Wert ist eine ganze Zahl ab 0. Die Zahlen hier sind ein erfundenes Beispiel:

```json
{
  "schemen": {
    "objekte": { "unveraendert": 5, "geaendert": 2, "neu": 1, "entfernt": 0, "nichtVergleichbar": 0 },
    "zeilen": { "geaendert": 3, "neu": 2, "entfernt": 1 }
  },
  "pcrs": {
    "objekte": { "unveraendert": 7, "geaendert": 1, "neu": 0, "entfernt": 0, "nichtVergleichbar": 0 },
    "faelle": { "geaendert": 1, "neu": 1, "entfernt": 0 }
  }
}
```

`objekte` zählt Schemen bzw. PCRs je Änderungsart, `zeilen` und `faelle` die geänderten, neuen und entfernten Zeilen bzw. Fälle.

**Beide Richtungen:** `accept:real` prüft zuerst `Ausgangsstand → Vergleichsstand` gegen die Datei, danach einen eigenen Vergleich mit getauschten Ständen wie „Tauschen“ in der App (`getauscht (Vergleichsstand → Ausgangsstand)`). Deren Sollwerte werden abgeleitet: „neu“ und „entfernt“ tauschen den Platz, bei Objekten wie bei Zeilen und Fällen, alles andere bleibt gleich. Die getauschte Richtung steht nicht in der Datei. Die Grenze von 1 s gilt nur für die Hinrichtung.

**Ausgabe** je Paar, unter der Vergleichsbilanz:

- passt alles: `Sollwerte Ausgangsstand → Vergleichsstand: passend` und dasselbe für `getauscht (Vergleichsstand → Ausgangsstand)`.
- **Abweichung:** `Sollwerte <Richtung>: 1 Abweichung` bzw. `n Abweichungen`, darunter je Wert eine Zeile, zum Beispiel `Paar <name>, Ausgangsstand → Vergleichsstand: pcrs.objekte.entfernt Soll 0, Ist 2 (gefunden: P001, P002)`. Bei `geaendert`, `neu`, `entfernt` und `nichtVergleichbar` der Objekte stehen die gefundenen Namen dabei, höchstens zehn, dann `… und n weitere`; bei keinem `keine`.
- **Fehlerhafte Datei:** `Sollwerte: erwartet.json fehlerhaft`, darunter je Fehler Datei und Stelle, etwa `<Pfad>/erwartet.json: kein gültiges JSON (…)`, `…: pcrs.faelle.neu: Schlüssel fehlt`, `…: schemen.objekte.neue: unbekannter Schlüssel` oder `…: schemen.zeilen.neu: muss eine ganze Zahl ab 0 sein, ist -1`.
- **Ohne Datei:** `Sollwerte: keine Sollwerte (erwartet.json fehlt)`. Das ist kein Fehler.

Eine Abweichung oder eine fehlerhafte Datei lässt den Lauf fehlschlagen (`Sollwerte aus erwartet.json`), aber erst, nachdem alle Paare geprüft sind. Eine Abweichung im ersten Paar verdeckt also keine im zweiten.

**Ohne `erwartet.json` heißt grün hier nur: kein Absturz und unter 1 s.** Für ein solches Paar prüft `accept:real` die Zahlen der Vergleichsbilanz gegen nichts. Dann beide Richtungen von Hand prüfen, auch nach „Tauschen“: Aus entfernt wird neu, nicht vergleichbar bleibt. Besser: eine `erwartet.json` anlegen.

Sollwerte für ein neues Paar mit einem Skript aus dem Stand zählen, nicht herleiten. Bei PROJ-5 fehlten in den hergeleiteten Werten die PCRs ohne Aufrufer (`docs/rpdasc00-format.md`).

## Dokumentation

`accept:real` prüft die Dokumentation (PROJ-6) an jedem Export, auch wenn der PR den Import nicht ändert. Startobjekte sind alle Hauptschemen des Exports, dazu jedes weitere Startobjekt, das in den Sollwerten für diesen Export steht (Schema vor PCR gleichen Namens). Erzeugt wird wie beim Herunterladen in der App: beide Formate, HTML mit eingebetteten Schriften, ohne „ohne PCRs“.

### Dokumentationsbilanz

Je Startobjekt (`scripts/accept-real/documentation-balance.ts`):

- **Anzahlen:** Schemen, Schemazeilen, PCRs und Fälle werden aus dem Dateitext zurückgelesen (Abschnitte, Tabellenzeilen, Fälle im Fall-Baum ohne die ESG- und Lohnart-Ebenen), ebenso die Einträge in „Hinweise zum Stand“ (nicht enthalten, fehlend, Diagnosen) und die Kennzeichen „nur über deaktivierte Aufrufe“. Verglichen wird mit der Aufrufhülle, die die Bilanz selbst über alle Aufrufe des Stands zählt (auch deaktivierte), nicht mit der Hülle des Bausteins. Fehlend und Diagnosen beziehen sich auf den ganzen Stand, „nicht enthalten“ gibt es nur bei einem Hauptschema.
- **Markdown und HTML** müssen in allen Anzahlen übereinstimmen.
- **Laufzeit:** jede Erzeugung unter 1 s.
- **Byte-Gleichheit:** zweimal erzeugen ergibt denselben Text.
- **Keine externen Verweise in der HTML-Datei:** geprüft werden Tags und CSS, nicht der Text. Verweis-Attribute (`href`, `src`, `action`, …) dürfen nur Sprungmarken (`#…`) sein, `url()` nur `data:`; `@import` und Elemente wie `<script>`, `<iframe>`, `<base>` sind verboten. Eine Adresse in einem Kommentar des Exports ist kein Verweis.

**Ausgabe** je Startobjekt, zum Beispiel:

```
■ Dokumentation D000.txt, Startobjekt Schema D000
  Aufrufhülle: 1 Schema, 36 Schemazeilen, 0 PCRs, 0 Fälle; nicht enthalten 0, fehlend 28, Diagnosen 28
  Markdown: 3 ms, 6 KB, byte-gleich; Dokument 1 / 36 / 0 / 0; nur deaktiviert 0, nicht enthalten 0, fehlend 28, Diagnosen 28
  HTML: 4 ms, 100 KB, byte-gleich; Dokument 1 / 36 / 0 / 0; nur deaktiviert 0, nicht enthalten 0, fehlend 28, Diagnosen 28
  Bilanz: passend
  Sollwerte: passend
```

`Dokument a / b / c / d` sind Schemen, Schemazeilen, PCRs und Fälle. Jede Abweichung steht als eigene Zeile unter `Bilanz: n Abweichung(en)`, etwa `D000.txt, Startobjekt D000, Markdown: faelle Dokument 6847, Aufrufhülle 6848`, `D000.txt, Startobjekt D000, HTML: Erzeugung 1234 ms (über 1 s)` oder `D000.txt, Startobjekt D000, HTML: externer Verweis src="bild.png"`.

### Sollwerte: `dokumentation/erwartet.json`

Die Bilanz allein bleibt grün, wenn Zähler und Erzeuger derselben falschen Regel folgen (etwa deaktivierten Aufrufen nicht). Deshalb prüft `accept:real` zusätzlich feste Sollwerte aus `fixtures/private/dokumentation/erwartet.json` (`scripts/accept-real/documentation-expected.ts`). Aufbau: Dateiname des Exports → Name des Startobjekts → acht ganze Zahlen ab 0, alle Pflicht, andere Schlüssel nicht erlaubt. Die Zahlen hier sind ein erfundenes Beispiel:

```json
{
  "Beispiel.txt": {
    "Z000": {
      "schemen": 4, "schemazeilen": 18, "pcrs": 4, "faelle": 4,
      "nurDeaktiviert": 1, "nichtEnthalten": 0, "fehlend": 1, "diagnosen": 2
    }
  }
}
```

`schemen`, `schemazeilen`, `pcrs`, `faelle` und `nurDeaktiviert` zählen, was in der Dokumentation steht (ohne „ohne PCRs“). `nichtEnthalten`, `fehlend` und `diagnosen` zählen die Einträge in „Hinweise zum Stand“. Ist-Werte sind die Anzahlen der HTML-Datei (Markdown muss ohnehin gleich zählen).

**Ausgabe** unter der Bilanz:

- passt alles: `Sollwerte: passend`.
- **Abweichung:** `Sollwerte: n Abweichung(en)`, darunter je Wert `<Export>, Startobjekt <Name>: <Schlüssel> Soll <n>, Ist <m>`.
- **Fehlerhafte Datei:** `Sollwerte: dokumentation/erwartet.json fehlerhaft`, darunter je Fehler Datei, Export, Startobjekt und Schlüssel, etwa `…: D000.txt › D000 › faelle: muss eine ganze Zahl ab 0 sein, ist -1`, `…: Schlüssel fehlt` oder `…: unbekannter Schlüssel`.
- **Startobjekt der Sollwerte nicht im Stand:** `<Export>, Startobjekt <Name>: weder Schema noch PCR im Stand (dokumentation/erwartet.json)`.
- **Ohne Datei oder ohne Eintrag:** `Sollwerte: ⚠ ohne Sollwerte geprüft (…)` mit dem Grund (`dokumentation/erwartet.json fehlt`, `kein Eintrag für Export …`, `kein Eintrag für Startobjekt …`); fehlt die Datei, steht das zusätzlich einmal vor der ersten Bilanz. Das ist kein Fehler, aber dann prüft nur die Bilanz.

Jede Abweichung der Bilanz oder der Sollwerte und eine fehlerhafte Datei lassen den Lauf fehlschlagen (`Dokumentationsbilanz und Sollwerte aus dokumentation/erwartet.json`), erst nachdem alle Exporte geprüft sind. Dateinamen werden unabhängig von der Unicode-Form verglichen (`groß`, Umlaute).

Sollwerte am Stand zählen, nicht aus der Dokumentation übernehmen.

### Screenshots

`accept:real:ui` nimmt je Export mit Hauptschema zusätzlich auf (erstes Hauptschema als Startobjekt):

- `<Export>__dokumentation-dialog__{hell,dunkel}__{1440,375}px.png`: der Dialog „Dokumentation erstellen“ über der Seite.
- `<Export>__dokumentation-html__hell__{1440,375}px.png`: die heruntergeladene HTML-Datei, im Browser geöffnet (Anfang der Datei). Nur hell, die Datei hat kein dunkles Layout.
- `<Export>__dokumentation-html-schema-meiste-zeilen__hell__{1440,375}px.png`: dieselbe HTML-Datei, an den Abschnitt des Schemas mit den meisten Zeilen gescrollt. Zu sehen ist die Schematabelle, nicht Kopf und Inhaltsverzeichnis.
- `<Export>__dokumentation-html-pcr-meiste-zeilen__hell__{1440,375}px.png`: ebenso an den Abschnitt der PCR mit den meisten Zeilen (Fall-Baum).

Gezählt werden nur die Objekte, die in dieser Dokumentation stehen (Aufrufhülle des ersten Hauptschemas, mit PCRs), ermittelt aus dem Stand des Imports. Bei Gleichstand gilt die Reihenfolge im Dokument: Schemen in der Reihenfolge ihres ersten Aufrufs, PCRs nach Namen. Die Layout-Prüfung (Überlauf, Überlagerung) läuft auf dem jeweiligen Abschnitt, Treffer stehen wie bei den anderen Ansichten im Bericht des Laufs. Enthält die Dokumentation keine PCR, steht im Bericht `übersprungen: dokumentation-html-pcr-meiste-zeilen (keine PCR in der Dokumentation des Hauptschemas)`; ohne Hauptschema entfallen alle Ansichten der Dokumentation mit `(kein Hauptschema)`.

Die heruntergeladene HTML-Datei bleibt nach dem Lauf neben den Screenshots liegen: `accept-screenshots/<Export>__dokumentation.html`, unter `accept:pr` in `accept-screenshots/pr-<Nummer>/`. Je Export gibt es eine Datei; jeder Lauf überschreibt sie. Am Ende des Laufs steht ihr Pfad unter den Screenshots. Sie enthält Kundenlogik und bleibt wie die Screenshots außerhalb von Git (`accept-screenshots/` ist gitignored), nicht weitergeben.
