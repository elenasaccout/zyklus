# Zyklus – mein eigener Periodentracker

Eine kleine Web-App (PWA). Alle Daten bleiben im Browser auf dem Gerät, es gibt keinen Server und keine Werbung.

## Dateien – was macht was?

| Datei | Aufgabe |
|---|---|
| `index.html` | Aufbau der Seite: Kalender, Statistik, Einstellungen, Eintrags-Fenster |
| `style.css` | Aussehen: Farben (hell und dunkel), Abstände, Kalenderfarben |
| `storage.js` | Laden und Speichern der Daten im Browser (`localStorage`) |
| `cycle.js` | Die Berechnung: Perioden erkennen, Durchschnitt, Vorhersage von Periode, Eisprung und fruchtbaren Tagen |
| `nutrition.js` | Texte zu den vier Zyklusphasen sowie Nährstoffe und Lebensmittel je Phase. Hier kannst du gut selbst etwas ergänzen. |
| `reminders.js` | Erstellt eine Kalenderdatei (.ics) mit den erwarteten Perioden und Erinnerungen |
| `account.js` | Anmeldung bei Supabase (E-Mail und Passwort) |
| `sync.js` | Gleicht deine Einträge zwischen deinen Geräten ab (die neueste Änderung gewinnt) |
| `share.js` | Teilen mit dem Partner und Ansehen-Modus (nur lesen) |
| `supabase/schema.sql` | Tabellen und Zugriffsregeln in der Datenbank |
| `app.js` | Verbindet alles: zeichnet die Oberfläche und reagiert auf Klicks |
| `sw.js` | Service Worker: Die App startet auch ohne Internet |
| `manifest.json` | Name und Icon, wenn die App auf dem Home-Bildschirm installiert ist |

## So wird gerechnet

- Blutungstage mit höchstens einem Tag Pause dazwischen zählen als **eine Periode**.
- **Zykluslänge** = Tage von einem Periodenbeginn bis zum nächsten. Gemittelt werden die letzten 6 Zyklen.
- **Eisprung** ≈ 14 Tage vor der nächsten erwarteten Periode.
- **Fruchtbar**: 5 Tage vor bis 1 Tag nach dem Eisprung. **Hohe Chance**: die 2 Tage davor und der Eisprungtag selbst.
- **Phasen**: Menstruation (Blutungstage), Follikelphase (danach bis kurz vor dem Eisprung), Ovulation (Eisprungtag ± 1 Tag), Lutealphase (danach bis zur nächsten Periode).
- Das ist eine Schätzung und **keine Verhütungsmethode**.

## Farben ändern

Alle Farben stehen als Variablen in `style.css`: oben für den hellen Modus, im Block `@media (prefers-color-scheme: dark)` für den dunklen. Die Phasenfarben (`--ph-…`) stehen weiter unten im Abschnitt „Phasen-Farben“.

## Lokal starten

```bash
python3 -m http.server 8417
```

Dann im Browser `http://localhost:8417` öffnen.

## Ideen für später

- Basaltemperatur und Ovulationstests eintragen, um die Eisprung-Schätzung zu verbessern
