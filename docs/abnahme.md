# Abnahme mit echten Exporten

Vor dem Merge, nur lokal: Die Factory hat keine echten Exporte und prüft nur mit synthetischen Fixtures. Geprüft wird der gepushte Stand des PRs, normalerweise mit `npm run accept:pr -- <Nummer>` (siehe unten). `fixtures/private/` (gitignored, nie committen) finden die Skripte auch in einem Worktree automatisch im Haupt-Checkout.

| Der PR ändert | Befehl | Fertig, wenn |
|---|---|---|
| Import | `npm run accept:real` | Bilanz je Export geprüft, Zeit für D000 nicht schlechter |
| Ansicht | `npm run accept:real:ui` | Screenshots der geänderten Ansichten angesehen, 1440 px und 375 px |
| Vergleich | beide | zusätzlich jedes Vergleichspaar grün gegen seine `erwartet.json` (beide Richtungen) |

`accept:pr` führt beide Befehle für den Stand des PRs aus. Die Screenshots liegen danach in `accept-screenshots/pr-<Nummer>/`, bei einem Lauf von `accept:real:ui` direkt im Checkout in `accept-screenshots/`.

## Einen Pull Request prüfen: `npm run accept:pr -- <Nummer>`

Aus einem beliebigen Checkout des Repos aufrufen, zum Beispiel `npm run accept:pr -- 92`. Der aufrufende Checkout behält Branch und Dateien. Das Skript:

1. prüft, dass `gh` installiert und angemeldet ist und der PR existiert. PRs aus einem Fork lehnt es ab, bevor es etwas holt oder installiert: Das Skript würde fremden Code lokal ausführen.
2. nennt PR-Nummer und geprüften Commit (`accept:pr: Pull Request #<Nummer>, Commit <SHA> (<Branch>)`).
3. holt den Kopf des PRs (`git fetch origin pull/<Nummer>/head`), prüft, dass er noch der von `gh` genannte Commit ist, und legt dafür einen losgelösten Worktree in einem frischen temporären Ordner (`accept-pr-…`) an.
4. führt dort `npm ci`, dann `npm run accept:real` und danach `npm run accept:real:ui` aus. Der zweite Lauf startet auch, wenn der erste rot ist. Schlägt `npm ci` fehl, läuft keiner von beiden.
5. kopiert die Screenshots (`*.png`) nach `accept-screenshots/pr-<Nummer>/` im aufrufenden Checkout. Eine frühere Fassung dieses Ordners wird ersetzt. Entstehen keine Screenshots, bleibt er unverändert. Echte Exporte werden nicht kopiert.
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
