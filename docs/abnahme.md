# Abnahme mit echten Exporten

Vor dem Merge, nur lokal: Die Factory hat keine echten Exporte und prüft nur mit synthetischen Fixtures. Geprüft wird der gepushte Stand des PRs in einem eigenen Worktree. `fixtures/private/` (gitignored, nie committen) finden die Skripte dort automatisch im Haupt-Checkout.

| Der PR ändert | Befehl | Fertig, wenn |
|---|---|---|
| Import | `npm run accept:real` | Bilanz je Export geprüft, Zeit für D000 nicht schlechter |
| Ansicht | `npm run accept:real:ui` | Screenshots der geänderten Ansichten in `accept-screenshots/` angesehen, 1440 px und 375 px |
| Vergleich | beide | zusätzlich jedes Vergleichspaar gegen seine `erwartet.md` abgeglichen |

## Vergleichspaare

Ein Paar liegt in `fixtures/private/vergleich/<name>/`: Ausgangsstand in `ausgang/*.txt`, Vergleichsstand in `vergleich/*.txt`, Sollwerte in `erwartet.md`.

**Grün heißt hier nur: kein Absturz und unter 1 s.** Die Zahlen der Vergleichsbilanz prüft `accept:real` nicht gegen `erwartet.md`, und es vergleicht nur in einer Richtung. Beides von Hand prüfen, auch nach „Tauschen“: Aus entfernt wird neu, nicht vergleichbar bleibt.

Sollwerte für ein neues Paar mit einem Skript aus dem Stand zählen, nicht herleiten. Bei PROJ-5 fehlten in den hergeleiteten Werten die PCRs ohne Aufrufer (`docs/rpdasc00-format.md`).
