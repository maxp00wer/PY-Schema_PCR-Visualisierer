# Design-System: Schema-Lupe

**Gefühl:** präzise. Ruhig und dicht wie eine gute IDE, ein Werkzeug für Fachleute, nicht verspielt. Bewusst kein SAP-Blau, keine SAP-Optik.

## Farben

### Basis
| Rolle | Hell | Dunkel |
|---|---|---|
| Primär (Petrol) | `#0F766E` | `#2DD4BF` |
| Hintergrund | `#FFFFFF` | `#0B0F14` |
| Fläche (Panels, Karten) | `#F8FAFC` | `#111827` |
| Rahmen | `#E2E8F0` | `#1F2937` |
| Text | `#0F172A` | `#E5E7EB` |
| Text gedämpft | `#64748B` | `#9CA3AF` |
| Fehler | `#DC2626` | `#F87171` |
| Warnung (z. B. unbekannte Zeile) | `#CA8A04` | `#FACC15` |
| Erfolg | `#16A34A` | `#4ADE80` |

### Elementtypen (überall gleich: Diagramm-Knoten, Badges, Suchtreffer, Legende)
| Typ | Hell | Dunkel | Darstellung |
|---|---|---|---|
| Schema | `#0F766E` | `#2DD4BF` | Knoten mit durchgezogenem Rand |
| Unterschema | `#0F766E` | `#2DD4BF` | gestrichelter Rand, Aufklapp-Pfeil |
| PCR | `#7C3AED` | `#A78BFA` | |
| Funktion | `#2563EB` | `#60A5FA` | |
| Operation | `#B45309` | `#FBBF24` | |
| Lohnart | `#15803D` | `#4ADE80` | |

Farben nie allein als Bedeutungsträger: Jeder Typ hat zusätzlich ein Kürzel-Badge (SCH, USC, PCR, FKT, OP, LA). Kontrast mind. WCAG AA.

### Vergleich (Diff)
Änderungsarten als Hintergrundtönung + Symbol + Text (+ neu, − entfernt, ~ geändert). Text auf der Tönung in der normalen Schriftfarbe, das Symbol in der Symbolfarbe (Tokens `--diff-*` bzw. `--diff-*-tint` in `src/index.css`).

| Änderungsart | Symbol | Hell Symbol / Tönung | Dunkel Symbol / Tönung |
|---|---|---|---|
| neu | `+` | `#15803D` / `#DCFCE7` | `#4ADE80` / `#052E16` |
| entfernt | `−` | `#B91C1C` / `#FEE2E2` | `#F87171` / `#450A0A` |
| geändert | `~` | `#92400E` / `#FEF3C7` | `#FBBF24` / `#422006` |

**Gegenüberstellung:** Zeilen auf ihrer Tönung mit Symbol (Text für Screenreader). Abweichende Felder fett und unterstrichen (`<mark>`), dazu als Text „abweichend: Par2“ bzw. „nur Text“, „aktiviert“, „deaktiviert“. Ein leeres abweichendes Feld steht als `–`. In der Spalte untereinander ist eine entfernte Zeile durchgestrichen.

**Ablaufdiagramm im Vergleich:** Knoten geänderter und neuer Zeilen (und PCR-Knoten) auf ihrer Tönung, dazu rechts im Knoten Symbol plus Text („~ geändert“, „+ neu“, Zusätze „nur Text“, „aktiviert“/„deaktiviert“ mit Ein/Aus-Symbol). Text auf der Tönung in der normalen Schriftfarbe, auch bei deaktivierten Zeilen. Entfernte Zeilen stehen als kleine Pille „− n Zeilen entfernt“ (Rahmen und Symbol in der Entfernt-Farbe, Tönung) mittig auf der Kante zwischen zwei Knoten; sie ist ein Button und öffnet die Gegenüberstellung an dieser Stelle. Zugeklappte Aufrufe, unter denen etwas abweicht, tragen rechts im Knoten den Hinweis „Änderungen darunter“ (Symbol in der Geändert-Farbe plus Text, ohne Tönung, denn der Aufruf selbst ist nicht geändert). Die Legende hat im Vergleich einen Abschnitt „Vergleich“.

## Typografie
- **Oberfläche:** Inter (via `@fontsource/inter`), 14 px Basis, Gewichte 400/500/600
- **Code** (Schemazeilen, PCR-Code, Lohnarten, Operationen): JetBrains Mono (via `@fontsource/jetbrains-mono`), 13 px
- Größen: 12 (Meta) · 14 (Text) · 16 (Abschnitt) · 20 (Seitentitel). Kein Text über 24 px.
- SAP-Bezeichner immer in Mono und unverändert (Groß-/Kleinschreibung, führende `/`).

## Komponenten
- **Bibliothek:** shadcn/ui, Tailwind-Tokens aus den Farben oben (CSS-Variablen für hell/dunkel)
- **Modus:** Hell/Dunkel, Standard folgt dem System, Umschalter in der Kopfzeile
- **Ecken:** 6 px (`rounded-md`), Badges 4 px
- **Schatten:** kaum; nur Popover/Dialoge. Flächen trennen sich über Rahmen.
- **Abstände:** kompakt, 4-px-Raster; Tabellen- und Listenzeilen 28–32 px hoch
- **Layout:** IDE-Dreispalter: links Navigation/Suche (~280 px, einklappbar), Mitte Diagramm, rechts Detailansicht (~400 px, einklappbar). Kopfzeile mit Dateiname, Suche, Modus-Umschalter.
- **Leerer Zustand:** großes Drop-Feld „RPDASC00-Export hierher ziehen“ + Hinweis, dass nichts hochgeladen wird
- **Interaktion:** alles per Tastatur bedienbar; `/` oder `Strg+K` fokussiert die Suche; sichtbarer Fokusring in Primärfarbe
